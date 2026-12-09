const crypto = require("crypto");
const User = require("../models/user");
const {
    sendSignupOtpEmail,
    sendResendOtpEmail,
    sendPasswordResetEmail,
    sendPasswordChangedEmail,
    sendWelcomeEmail,
} = require("../utils/mailer");

const OTP_EXPIRY_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const MAX_OTP_RESENDS = 5;
const RESET_EXPIRY_MS = 20 * 60 * 1000;

function hashValue(value) {
    return crypto.createHash("sha256").update(String(value)).digest("hex");
}

function timingSafeHashMatch(hashA, hashB) {
    if (!hashA || !hashB) return false;
    const bufA = Buffer.from(hashA, "utf8");
    const bufB = Buffer.from(hashB, "utf8");
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
}

function getSafeRedirectUrl(url) {
    if (typeof url === "string" && url.startsWith("/") && !url.startsWith("//")) {
        return url;
    }
    return "/listings";
}

function maskEmail(email) {
    if (!email || !email.includes("@")) return "";
    const [local, domain] = email.split("@");
    const visible = local.slice(0, 2);
    return `${visible}${"*".repeat(Math.max(2, local.length - 2))}@${domain}`;
}

function regenerateAndLogin(req, user, redirectUrl, successMsg, next) {
    req.session.regenerate((err) => {
        if (err) return next(err);
        req.login(user, (loginErr) => {
            if (loginErr) return next(loginErr);
            req.flash("success", successMsg);
            return req.session.save(() => {
                return resRedirect(req, redirectUrl);
            });
        });
    });
}

function resRedirect(req, redirectUrl) {
    req.res.redirect(getSafeRedirectUrl(redirectUrl));
}

module.exports.renderSignupForm = (req, res) => {
    res.render("users/signup.ejs");
};

module.exports.signup = async (req, res, next) => {
    try {
        const username = (req.body.username || "").trim();
        const email = (req.body.email || "").trim().toLowerCase();
        const password = req.body.password || "";

        if (!username || !email || !password) {
            req.flash("error", "All fields are required.");
            return res.redirect("/signup");
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            req.flash("error", "Please enter a valid email address.");
            return res.redirect("/signup");
        }

        if (password.length < 6) {
            req.flash("error", "Password must be at least 6 characters long.");
            return res.redirect("/signup");
        }

        const existingEmail = await User.findOne({ email });
        if (existingEmail) {
            req.flash("error", "An account with this email already exists.");
            return res.redirect("/signup");
        }

        const existingUsername = await User.findOne({ username });
        if (existingUsername) {
            req.flash("error", "This username is already taken.");
            return res.redirect("/signup");
        }

        const otp = String(crypto.randomInt(100000, 1000000));
        const newUser = new User({
            email,
            username,
            isVerified: false,
            otpHash: hashValue(otp),
            otpExpires: new Date(Date.now() + OTP_EXPIRY_MS),
            otpAttempts: 0,
            otpLastSentAt: new Date(),
            otpResendCount: 0,
        });

        const registeredUser = await User.register(newUser, password);

        try {
            await sendSignupOtpEmail(email, username, otp);
        } catch (mailErr) {
            console.error("Signup OTP email delivery failed:", mailErr.message);
            await User.findByIdAndDelete(registeredUser._id);
            req.flash("error", "Unable to send verification email right now. Please try again.");
            return res.redirect("/signup");
        }

        req.session.pendingUserId = registeredUser._id.toString();
        req.flash("success", "Verification code sent to your email.");
        return res.redirect("/verify-otp");
    } catch (e) {
        if (e.code === 11000) {
            req.flash("error", "Username or email is already registered.");
        } else {
            req.flash("error", e.message || "Unable to complete registration.");
        }
        return res.redirect("/signup");
    }
};

module.exports.renderVerifyOtp = async (req, res) => {
    const pendingUserId = req.session.pendingUserId;
    if (!pendingUserId) {
        req.flash("error", "No pending verification found. Please sign up or log in.");
        return res.redirect("/login");
    }

    const user = await User.findById(pendingUserId);
    if (!user || user.isVerified !== false) {
        delete req.session.pendingUserId;
        req.flash("error", "Verification session expired. Please log in.");
        return res.redirect("/login");
    }

    const elapsed = user.otpLastSentAt ? Date.now() - user.otpLastSentAt.getTime() : RESEND_COOLDOWN_MS;
    const cooldownSeconds = Math.max(0, Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000));

    res.render("users/verify-otp.ejs", {
        maskedEmail: maskEmail(user.email),
        cooldownSeconds,
    });
};

module.exports.verifyOtp = async (req, res, next) => {
    const pendingUserId = req.session.pendingUserId;
    if (!pendingUserId) {
        req.flash("error", "Verification session expired. Please log in.");
        return res.redirect("/login");
    }

    const user = await User.findById(pendingUserId);
    if (!user || user.isVerified !== false) {
        delete req.session.pendingUserId;
        req.flash("error", "Account is already verified or no longer exists.");
        return res.redirect("/login");
    }

    const otp = (req.body.otp || "").trim();
    if (!/^\d{6}$/.test(otp)) {
        req.flash("error", "Please enter a valid 6-digit verification code.");
        return res.redirect("/verify-otp");
    }

    if (user.otpAttempts >= MAX_OTP_ATTEMPTS) {
        req.flash("error", "Too many failed attempts. Please request a new verification code.");
        return res.redirect("/verify-otp");
    }

    if (!user.otpExpires || user.otpExpires.getTime() < Date.now()) {
        req.flash("error", "Verification code has expired. Please request a new one.");
        return res.redirect("/verify-otp");
    }

    const submittedHash = hashValue(otp);
    if (!timingSafeHashMatch(submittedHash, user.otpHash)) {
        user.otpAttempts = (user.otpAttempts || 0) + 1;
        await user.save();
        const remaining = Math.max(0, MAX_OTP_ATTEMPTS - user.otpAttempts);
        req.flash("error", remaining > 0 ? `Incorrect code. ${remaining} attempt(s) remaining.` : "Maximum attempts reached. Please resend a new code.");
        return res.redirect("/verify-otp");
    }

    const shouldSendWelcome = !user.welcomeEmailSent;
    user.isVerified = true;
    user.otpHash = undefined;
    user.otpExpires = undefined;
    user.otpAttempts = 0;
    user.otpLastSentAt = undefined;
    user.otpResendCount = 0;
    if (shouldSendWelcome) {
        user.welcomeEmailSent = true;
    }
    await user.save();

    if (shouldSendWelcome) {
        const baseUrl = (process.env.BASE_URL || `${req.protocol}://${req.get("host")}`).replace(/\/$/, "");
        try {
            await sendWelcomeEmail(user.email, user.username, baseUrl);
        } catch (mailErr) {
            console.error("Welcome email delivery failed:", mailErr.message);
        }
    }

    const redirectUrl = req.session.redirectUrl || "/listings";
    delete req.session.pendingUserId;

    return regenerateAndLogin(req, user, redirectUrl, "Email verified! Welcome to WanderLust!", next);
};

module.exports.resendOtp = async (req, res) => {
    const pendingUserId = req.session.pendingUserId;
    if (!pendingUserId) {
        req.flash("error", "Verification session expired. Please log in.");
        return res.redirect("/login");
    }

    const user = await User.findById(pendingUserId);
    if (!user || user.isVerified !== false) {
        delete req.session.pendingUserId;
        req.flash("error", "Account is already verified.");
        return res.redirect("/login");
    }

    if ((user.otpResendCount || 0) >= MAX_OTP_RESENDS) {
        req.flash("error", "Maximum resend limit reached. Please try again later.");
        return res.redirect("/verify-otp");
    }

    const elapsed = user.otpLastSentAt ? Date.now() - user.otpLastSentAt.getTime() : RESEND_COOLDOWN_MS;
    if (elapsed < RESEND_COOLDOWN_MS) {
        const waitSec = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
        req.flash("error", `Please wait ${waitSec} seconds before requesting another code.`);
        return res.redirect("/verify-otp");
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    user.otpHash = hashValue(otp);
    user.otpExpires = new Date(Date.now() + OTP_EXPIRY_MS);
    user.otpAttempts = 0;
    user.otpLastSentAt = new Date();
    user.otpResendCount = (user.otpResendCount || 0) + 1;
    await user.save();

    try {
        await sendResendOtpEmail(user.email, user.username, otp);
        req.flash("success", "A new verification code has been sent to your email.");
    } catch (mailErr) {
        console.error("Resend OTP email delivery failed:", mailErr.message);
        req.flash("error", "Unable to send verification email right now. Please try again.");
    }

    return res.redirect("/verify-otp");
};

module.exports.renderLoginForm = (req, res) => {
    res.render("users/login.ejs");
};

module.exports.login = async (req, res, next) => {
    const email = (req.body.email || "").trim().toLowerCase();
    const password = req.body.password || "";

    if (!email || !password) {
        req.flash("error", "Email and password are required.");
        return res.redirect("/login");
    }

    const user = await User.findOne({ email });
    if (!user) {
        req.flash("error", "Invalid email or password.");
        return res.redirect("/login");
    }

    if (user.isVerified === false) {
        req.session.pendingUserId = user._id.toString();
        req.flash("error", "Please verify your email before logging in.");
        return res.redirect("/verify-otp");
    }

    const { user: authenticatedUser, error } = await user.authenticate(password);
    if (error || !authenticatedUser) {
        req.flash("error", "Invalid email or password.");
        return res.redirect("/login");
    }

    const redirectUrl = res.locals.redirectUrl || "/listings";
    return regenerateAndLogin(req, authenticatedUser, redirectUrl, "Welcome back to WanderLust!", next);
};

module.exports.renderForgotPassword = (req, res) => {
    res.render("users/forgot-password.ejs");
};

module.exports.forgotPassword = async (req, res) => {
    const email = (req.body.email || "").trim().toLowerCase();
    const genericMsg = "If an account with that email exists, we have sent a password reset link.";

    if (!email) {
        req.flash("error", "Please enter your email address.");
        return res.redirect("/forgot-password");
    }

    try {
        const user = await User.findOne({ email });
        if (user) {
            const rawToken = crypto.randomBytes(32).toString("hex");
            user.resetTokenHash = hashValue(rawToken);
            user.resetTokenExpires = new Date(Date.now() + RESET_EXPIRY_MS);
            await user.save();

            const baseUrl = (process.env.BASE_URL || `${req.protocol}://${req.get("host")}`).replace(/\/$/, "");
            const resetUrl = `${baseUrl}/reset-password/${rawToken}`;

            try {
                await sendPasswordResetEmail(user.email, user.username, resetUrl);
            } catch (mailErr) {
                console.error("Password reset email delivery failed:", mailErr.message);
            }
        }
    } catch (err) {
        console.error("Forgot password error:", err.message);
    }

    req.flash("success", genericMsg);
    return res.redirect("/forgot-password");
};

module.exports.renderResetPassword = async (req, res) => {
    const tokenHash = hashValue(req.params.token);
    const user = await User.findOne({
        resetTokenHash: tokenHash,
        resetTokenExpires: { $gt: Date.now() },
    });

    if (!user) {
        req.flash("error", "Password reset link is invalid or has expired.");
        return res.redirect("/forgot-password");
    }

    res.render("users/reset-password.ejs", { token: req.params.token });
};

module.exports.resetPassword = async (req, res) => {
    const { token } = req.params;
    const password = req.body.password || "";
    const confirmPassword = req.body.confirmPassword || "";

    const tokenHash = hashValue(token);
    const user = await User.findOne({
        resetTokenHash: tokenHash,
        resetTokenExpires: { $gt: Date.now() },
    });

    if (!user) {
        req.flash("error", "Password reset link is invalid or has expired.");
        return res.redirect("/forgot-password");
    }

    if (password.length < 6) {
        req.flash("error", "Password must be at least 6 characters long.");
        return res.redirect(`/reset-password/${token}`);
    }

    if (password !== confirmPassword) {
        req.flash("error", "Passwords do not match.");
        return res.redirect(`/reset-password/${token}`);
    }

    await user.setPassword(password);
    user.resetTokenHash = undefined;
    user.resetTokenExpires = undefined;
    await user.save();

    try {
        await sendPasswordChangedEmail(user.email, user.username);
    } catch (mailErr) {
        console.error("Password changed notification failed:", mailErr.message);
    }

    req.flash("success", "Your password has been reset. You can now log in.");
    return res.redirect("/login");
};

module.exports.logout = (req, res, next) => {
    req.logOut((err) => {
        if (err) {
            return next(err);
        }
        req.flash("success", "You are logged out!");
        res.redirect("/listings");
    });
};
