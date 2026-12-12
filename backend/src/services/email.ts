import nodemailer from "nodemailer";
import {env} from "../../env.ts";

const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT),
    secure: true,
    auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_API_KEY,
    },
});

export const sendPasswordResetOTP = async (email: string, otp: string) => {
    return await transporter.sendMail({
        from: env.SMTP_FROM,
        to: email,
        subject: "AttendScan Password Reset OTP",
        text: `Your AttendScan password reset OTP is ${otp}. This OTP expires in 5 minutes.`,
        html: `
            <h2>AttendScan Password Reset</h2>
            
            <p>Your password reset OTP is:</p>
            
            <h1>${otp}</h1>
            
            <p>This OTP will expire in 5 minutes.</p>
            
            <p>If you did not request a password reset, you can ignore this email.</p>
        `,
    });
};

export const sendAccountApprovedEmail = async (role: "student" | "admin", email: string, name: string, ID: string, password: string) => {
    return await transporter.sendMail({
        from: env.SMTP_FROM,
        to: email,
        subject: "AttendScan Account Approved",
        text: `Hello ${name},\n\nYour AttendScan account has been approved. You can now log in with your ${role === "student" ? "Student ID" : "Employee ID"} (${ID}) and the password you chose when you applied.`,
        html: `
            <h2>AttendScan Account Approved</h2>
            <p>Hello ${name},</p>
            <p>Your AttendScan account has been approved. </p>
            <p>Log in with your ID and your password.</p>
            <ul>
                <li><strong>${role === "student" ? "Student ID" : "Employee ID"}:</strong> ${ID}</li>
                <li><strong>Password:</strong> ${password}</li>
            </ul>
            <p>Please log in at https:www.attendscan.app/${role === "student" ? "student" : "admin"}-login</p>
        `,
    });
};

export const sendEmailUpdateEmail = async (email: string, name: string) => {
    return await transporter.sendMail({
        from: env.SMTP_FROM,
        to: email,
        subject: "AttendScan Email Updated",
        text: "Your AttendScan account email address has been updated.",
        html: `
            <h2>AttendScan Email Updated</h2>
            <p>Dear ${name},</p>
            <p>Your AttendScan account email address has been updated successfully.</p>
        `,
    });
};

const escapeHtml = (value: string) => value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

export const sendApplicationRejectionEmail = async (
    email: string,
    applicantName: string,
    applicationType: "Student" | "Admin",
    reason: string,
) => {
    const safeName = escapeHtml(applicantName);
    const safeReason = escapeHtml(reason);
    const text = [
        `Hello ${applicantName},`,
        `Your ${applicationType.toLowerCase()} application to AttendScan was rejected.`,
        `Reason: ${reason}`,
        "Please correct the issue described above and submit a new application when ready.",
        "If you need help, contact your school administrator.",
    ].join("\n\n");

    const subject = `AttendScan ${applicationType} Application Update`;
    const html = `
        <h2>AttendScan Application Update</h2>
        <p>Hello ${safeName},</p>
        <p>Your <strong>${applicationType}</strong> application status is <strong>Rejected</strong>.</p>
        <p><strong>Reason:</strong> ${safeReason}</p>
        <p>Please correct the issue described above and submit a new application when ready.
        If you need help, contact your school administrator.</p>
    `;

    if (env.RESEND_API_KEY) {
        const response = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${env.RESEND_API_KEY}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                from: env.RESEND_FROM ?? env.SMTP_FROM,
                to: [email],
                subject,
                text,
                html,
            }),
        });
        if (!response.ok) {
            throw new Error(`Resend email delivery failed with status ${response.status}.`);
        }
        return { accepted: [email], rejected: [] as string[] };
    }

    return transporter.sendMail({
        from: env.SMTP_FROM,
        to: email,
        subject,
        text,
        html,
    });
};

export const sendOfficerAccountCreatedEmail = async (
    email: string,
    fullName: string,
    employeeId: string,
    password: string,
) => {
    const safeName = escapeHtml(fullName);
    const safeEmployeeId = escapeHtml(employeeId);
    const safePassword = escapeHtml(password);
    const subject = "AttendScan Attendance Officer Account";
    const text = [
        `Hello ${fullName},`,
        "An Attendance Officer account has been created for you.",
        `Your Employee ID is ${employeeId}.`,
        "Your administrator will provide your initial password separately.",
    ].join("\n\n");
    const html = `
        <h2>AttendScan Attendance Officer Account</h2>
        <p>Hello ${safeName},</p>
        <p>An Attendance Officer account has been created for you.</p>
        <p>Your Employee ID is <strong>${safeEmployeeId}</strong>.</p>
        <p>Your initial password is <strong>${safePassword}</strong>.</p>
        <p>Please log in at https://www.attendscan.app/officer-login</p>
    `;

    if (env.RESEND_API_KEY) {
        const response = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${env.RESEND_API_KEY}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                from: env.RESEND_FROM ?? env.SMTP_FROM,
                to: [email],
                subject,
                text,
                html,
            }),
        });
        if (!response.ok) throw new Error(`Resend email delivery failed with status ${response.status}.`);
        return { accepted: [email], rejected: [] as string[] };
    }

    return transporter.sendMail({ from: env.SMTP_FROM, to: email, subject, text, html });
};