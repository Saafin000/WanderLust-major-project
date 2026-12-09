const nodemailer = require("nodemailer");

function isSmtpConfigured() {
    return Boolean(
        process.env.EMAIL_HOST &&
        process.env.EMAIL_PORT &&
        process.env.EMAIL_USER &&
        process.env.EMAIL_PASS
    );
}

function createTransporter() {
    if (!isSmtpConfigured()) {
        throw new Error("Email configuration is missing (EMAIL_HOST, EMAIL_PORT, EMAIL_USER, EMAIL_PASS).");
    }

    const port = Number(process.env.EMAIL_PORT) || 587;
    const secure = process.env.EMAIL_SECURE === "true";

    return nodemailer.createTransport({
        host: process.env.EMAIL_HOST,
        port,
        secure,
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS,
        },
    });
}

function escapeHtml(str) {
    return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function wrapEmailHtml(title, bodyHtml) {
    return `
    <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; background-color: #f7f7f7; padding: 32px 16px; color: #222222;">
        <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #ebebeb; overflow: hidden;">
            <div style="padding: 24px 28px; border-bottom: 1px solid #ebebeb;">
                <span style="font-size: 20px; font-weight: 700; color: #fe424d;">WanderLust</span>
            </div>
            <div style="padding: 28px;">
                <h2 style="margin: 0 0 12px; font-size: 20px; color: #222222;">${escapeHtml(title)}</h2>
                ${bodyHtml}
            </div>
            <div style="padding: 16px 28px; background: #fafafa; border-top: 1px solid #ebebeb; font-size: 12px; color: #717171;">
                This is an automated security email from WanderLust.
            </div>
        </div>
    </div>`;
}

async function sendMail({ to, subject, text, html }) {
    const transporter = createTransporter();
    const address = process.env.SENDER_EMAIL || process.env.EMAIL_USER;
    const from = process.env.SENDER_NAME
        ? { name: process.env.SENDER_NAME, address }
        : address;
    await transporter.sendMail({ from, to, subject, text, html });
}

async function sendSignupOtpEmail(to, username, otp) {
    const safeUser = escapeHtml(username);
    const safeOtp = escapeHtml(otp);
    const subject = "Verify your WanderLust email address";
    const text = `Hi ${username},\n\nYour WanderLust verification code is: ${otp}\nThis code expires in 10 minutes.\nIf you did not create an account, please ignore this email.`;
    const html = wrapEmailHtml(
        "Verify your email address",
        `<p style="margin: 0 0 16px; color: #444444; line-height: 1.5;">Hi ${safeUser},</p>
         <p style="margin: 0 0 16px; color: #444444; line-height: 1.5;">Use the 6-digit verification code below to complete your WanderLust registration. This code expires in <strong>10 minutes</strong>.</p>
         <div style="margin: 20px 0; padding: 16px; background: #fff5f6; border: 1px solid #fe424d; border-radius: 12px; text-align: center; font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #222222;">${safeOtp}</div>
         <p style="margin: 0; font-size: 13px; color: #717171;">If you did not request this code, you can safely ignore this email.</p>`
    );
    await sendMail({ to, subject, text, html });
}

async function sendResendOtpEmail(to, username, otp) {
    const safeUser = escapeHtml(username);
    const safeOtp = escapeHtml(otp);
    const subject = "Your new WanderLust verification code";
    const text = `Hi ${username},\n\nYour new WanderLust verification code is: ${otp}\nPrevious codes are no longer valid. This code expires in 10 minutes.`;
    const html = wrapEmailHtml(
        "Your new verification code",
        `<p style="margin: 0 0 16px; color: #444444; line-height: 1.5;">Hi ${safeUser},</p>
         <p style="margin: 0 0 16px; color: #444444; line-height: 1.5;">Here is your new 6-digit verification code. Any previous code is now invalid. This code expires in <strong>10 minutes</strong>.</p>
         <div style="margin: 20px 0; padding: 16px; background: #fff5f6; border: 1px solid #fe424d; border-radius: 12px; text-align: center; font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #222222;">${safeOtp}</div>
         <p style="margin: 0; font-size: 13px; color: #717171;">If you did not request this code, please secure your account.</p>`
    );
    await sendMail({ to, subject, text, html });
}

async function sendPasswordResetEmail(to, username, resetUrl) {
    const safeUser = escapeHtml(username);
    const safeUrl = escapeHtml(resetUrl);
    const subject = "Reset your WanderLust password";
    const text = `Hi ${username},\n\nReset your WanderLust password using the link below (valid for 20 minutes):\n${resetUrl}\n\nIf you did not request a password reset, please ignore this email.`;
    const html = wrapEmailHtml(
        "Reset your password",
        `<p style="margin: 0 0 16px; color: #444444; line-height: 1.5;">Hi ${safeUser},</p>
         <p style="margin: 0 0 20px; color: #444444; line-height: 1.5;">We received a request to reset your WanderLust password. Click the button below to choose a new password. This link expires in <strong>20 minutes</strong>.</p>
         <div style="margin: 24px 0; text-align: center;">
             <a href="${safeUrl}" style="display: inline-block; padding: 12px 24px; background-color: #fe424d; color: #ffffff; text-decoration: none; border-radius: 10px; font-weight: 600;">Reset Password</a>
         </div>
         <p style="margin: 0; font-size: 13px; color: #717171;">If you did not request a password reset, you can safely ignore this email.</p>`
    );
    await sendMail({ to, subject, text, html });
}

async function sendPasswordChangedEmail(to, username) {
    const safeUser = escapeHtml(username);
    const subject = "Your WanderLust password was changed";
    const text = `Hi ${username},\n\nYour WanderLust password was successfully changed. If you did not make this change, please reset your password immediately.`;
    const html = wrapEmailHtml(
        "Password changed",
        `<p style="margin: 0 0 16px; color: #444444; line-height: 1.5;">Hi ${safeUser},</p>
         <p style="margin: 0 0 16px; color: #444444; line-height: 1.5;">This is a confirmation that your WanderLust account password was just changed.</p>
         <p style="margin: 0; font-size: 13px; color: #717171;">If you did not make this change, please reset your password immediately.</p>`
    );
    await sendMail({ to, subject, text, html });
}

async function sendWelcomeEmail(to, username, baseUrl) {
    const safeUser = escapeHtml(username);
    const exploreUrl = `${String(baseUrl || "").replace(/\/$/, "")}/listings`;
    const safeExploreUrl = escapeHtml(exploreUrl);
    const subject = "Welcome to WanderLust — Your journey starts here!";
    const text = `Hi ${username},\n\nThank you for joining WanderLust! Your email has been successfully verified.\n\nStart exploring stays and destinations: ${exploreUrl}\n\nWarm regards,\nThe WanderLust Team`;
    const html = wrapEmailHtml(
        "Welcome to WanderLust!",
        `<p style="margin: 0 0 16px; color: #444444; line-height: 1.5;">Hi ${safeUser},</p>
         <p style="margin: 0 0 16px; color: #444444; line-height: 1.5;">Thank you for joining WanderLust! Your email has been successfully verified, and your account is ready.</p>
         <p style="margin: 0 0 20px; color: #444444; line-height: 1.5;">Explore handpicked stays, scenic retreats, and unforgettable destinations around the world.</p>
         <div style="margin: 24px 0; text-align: center;">
             <a href="${safeExploreUrl}" style="display: inline-block; padding: 12px 24px; background-color: #fe424d; color: #ffffff; text-decoration: none; border-radius: 10px; font-weight: 600;">Explore Stays</a>
         </div>
         <p style="margin: 0; font-size: 13px; color: #717171;">Warm regards,<br>The WanderLust Team</p>`
    );
    await sendMail({ to, subject, text, html });
}

module.exports = {
    isSmtpConfigured,
    sendSignupOtpEmail,
    sendResendOtpEmail,
    sendPasswordResetEmail,
    sendPasswordChangedEmail,
    sendWelcomeEmail,
};
