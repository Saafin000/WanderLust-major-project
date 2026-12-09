const express = require("express");
const router = express.Router();
const passport = require("passport");
const rateLimit = require("express-rate-limit");
const wrapAsync = require("../utils/wrapAsync.js");
const { saveRedirectUrl } = require("../middleware.js");
const userController = require("../controllers/users.js");

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: "Too many requests. Please try again later.",
});

const otpLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    standardHeaders: true,
    legacyHeaders: false,
    message: "Too many verification attempts. Please try again later.",
});

router.route("/signup")
    .get(userController.renderSignupForm)
    .post(authLimiter, wrapAsync(userController.signup));

router.route("/verify-otp")
    .get(wrapAsync(userController.renderVerifyOtp))
    .post(otpLimiter, wrapAsync(userController.verifyOtp));

router.post("/resend-otp", otpLimiter, wrapAsync(userController.resendOtp));

router.route("/login")
    .get(userController.renderLoginForm)
    .post(
        authLimiter,
        saveRedirectUrl,
        wrapAsync(userController.login)
    );

router.route("/forgot-password")
    .get(userController.renderForgotPassword)
    .post(authLimiter, wrapAsync(userController.forgotPassword));

router.route("/reset-password/:token")
    .get(wrapAsync(userController.renderResetPassword))
    .post(authLimiter, wrapAsync(userController.resetPassword));

router.get("/logout", userController.logout);

module.exports = router;
