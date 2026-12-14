import dotenv from "dotenv";
dotenv.config();
import nodemailer from "nodemailer";

const EMAIL_SUBJECT = "Admin Login OTP Verification";
const SENDER_NAME = "Ecommerce Admin";

const buildOtpEmailHtml = (otp) => `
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
        `;

const transporter =
    process.env.EMAIL_USER && process.env.EMAIL_PASS
        ? nodemailer.createTransport({
              service: "gmail",
              auth: {
                  user: process.env.EMAIL_USER,
                  pass: process.env.EMAIL_PASS,
              },
          })
        : null;

const postEmailRequest = async (url, headers, payload, providerName) => {
    const response = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...headers,
        },
        body: JSON.stringify(payload),
    });

    const responseText = await response.text();
    if (!response.ok) {
        throw new Error(`${providerName} API error (${response.status}): ${responseText}`);
    }

    return responseText ? JSON.parse(responseText) : {};
};

const sendWithBrevo = async (toEmail, html) => {
    const senderEmail = (process.env.EMAIL_FROM || process.env.EMAIL_USER || "").trim();
    if (!senderEmail) {
        throw new Error("EMAIL_FROM or EMAIL_USER is required when using BREVO_API_KEY");
    }

    return postEmailRequest(
        "https://api.brevo.com/v3/smtp/email",
        {
            accept: "application/json",
            "api-key": process.env.BREVO_API_KEY.trim(),
        },
        {
            sender: { name: SENDER_NAME, email: senderEmail },
            to: [{ email: toEmail }],
            subject: EMAIL_SUBJECT,
            htmlContent: html,
        },
        "Brevo"
    );
};

const sendWithResend = async (toEmail, html) => {
    const fromAddress = (process.env.EMAIL_FROM || `${SENDER_NAME} <onboarding@resend.dev>`).trim();

    return postEmailRequest(
        "https://api.resend.com/emails",
        {
            Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`,
        },
        {
            from: fromAddress,
            to: [toEmail],
            subject: EMAIL_SUBJECT,
            html,
        },
        "Resend"
    );
};

export const sendOtpEmail = async (toEmail, otp) => {
    const html = buildOtpEmailHtml(otp);

    if (process.env.BREVO_API_KEY?.trim()) {
        return await sendWithBrevo(toEmail, html);
    }

    if (process.env.RESEND_API_KEY?.trim()) {
        return await sendWithResend(toEmail, html);
    }

    if (transporter) {
        return await transporter.sendMail({
            from: `"${SENDER_NAME}" <${process.env.EMAIL_USER}>`,
            to: toEmail,
            subject: EMAIL_SUBJECT,
            html,
        });
    }

    throw new Error(
        "No email provider configured. Set BREVO_API_KEY, RESEND_API_KEY, or EMAIL_USER/EMAIL_PASS."
    );
};

export default transporter;
