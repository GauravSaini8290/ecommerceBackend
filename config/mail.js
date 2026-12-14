import dotenv from "dotenv";
dotenv.config();
import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
    },
});

export const sendOtpEmail = async (toEmail, otp) => {
    const mailOptions = {
        from: `"Ecommerce Admin" <${process.env.EMAIL_USER}>`,
        to: toEmail,
        subject: "Admin Login OTP Verification",
        html: `
        <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 500px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 10px; background-color: #ffffff;">
            <div style="text-align: center; margin-bottom: 20px;">
                <h2 style="color: #1e293b; margin: 0; font-size: 24px;">Admin Portal Login</h2>
                <p style="color: #64748b; font-size: 14px; margin-top: 6px;">Two-Factor Authentication</p>
            </div>
            <p style="color: #334155; font-size: 15px; line-height: 1.5;">Hello Admin,</p>
            <p style="color: #334155; font-size: 15px; line-height: 1.5;">Use the following One-Time Password (OTP) to complete your login to the admin dashboard:</p>
            <div style="text-align: center; margin: 28px 0;">
                <span style="font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #2563eb; background-color: #eff6ff; padding: 12px 28px; border-radius: 8px; display: inline-block; border: 1px dashed #bfdbfe;">
                    ${otp}
                </span>
            </div>
            <p style="color: #475569; font-size: 14px; line-height: 1.5;">
                ⏱️ This OTP is valid for <strong>5 minutes</strong>.
            </p>
            <p style="color: #dc2626; font-size: 13px; line-height: 1.4;">
                ⚠️ For security reasons, do not share this OTP with anyone.
            </p>
            <hr style="border: none; border-top: 1px solid #f1f5f9; margin: 24px 0;" />
            <p style="color: #94a3b8; font-size: 12px; text-align: center; margin: 0;">
                If you did not attempt to log in, please secure your admin account immediately.
            </p>
        </div>
        `,
    };

    return await transporter.sendMail(mailOptions);
};

export default transporter;
