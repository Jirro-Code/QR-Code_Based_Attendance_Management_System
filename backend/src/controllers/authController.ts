import { attendanceOfficers, officerPasswordResetOTP, users, passwordResetOTP } from "../db/schema.ts";
import { db } from "../db/connections.ts";
import { comparePassword } from "../utils/password.ts";
import { sendPasswordResetOTP } from "../services/email.ts";
import { generatePasswordResetOTP, hashPasswordResetOTP, verifyPasswordResetOTP} from "../utils/otp.ts";
import { generateToken } from "../utils/jwt.ts";
import { type Request, type Response} from "express";
import { type AuthenticatedRequest } from "../middlewares/authToken.ts";
import { and, eq, isNull } from "drizzle-orm";
import { env } from "../../env.ts";
import { z } from "zod";
import ms from "ms";
import { getDeviceRestriction, prepareDeviceRequest, recordDeviceFailure, recordDeviceSuccess, recordSecurityAttempt } from "../services/deviceSecurity.ts";
import { isValidEmployeeId } from "../services/officerValidation.ts";

const isProduction = process.env.NODE_ENV === "production";

const cookieOptions = {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" as const : "lax" as const,
    path: "/",
    maxAge: ms(env.JWT_EXPIRES_IN as ms.StringValue)
};

const LOGIN_OTP_ATTEMPT_RESET_AFTER_MS = 4 * 24 * 60 * 60 * 1000;

const getLoginAndOTPLockMinutes = (attempts: number) => new Map([
    [5, 3],
    [8, 5],
    [11, 10],
    [14, 15],
    [17, 30],
    [20, 60],
    [23, 180],
    [26, 1440],
    [29, 4320]
]).get(attempts) ?? 0;

const hasValidDeviceCookie = (req: Request) => typeof req.cookies?.device_id === "string" && /^[a-f0-9]{64}$/.test(req.cookies.device_id);

export const loginUser = async (req: Request, res: Response) => {
    try{
        const usesLegacyAccountLockout = !hasValidDeviceCookie(req);
        const deviceId = await prepareDeviceRequest(req, res);
        const adminIdentifier = req.body.role === "admin" ? String(req.body.employeeId).trim() : "";
        const isLegacyAdminEmail = req.body.role === "admin" && adminIdentifier.includes("@");
        if (req.body.role === "admin" && !isLegacyAdminEmail && !isValidEmployeeId(adminIdentifier.toUpperCase())) {
            return res.status(400).json({ message: "Employee ID must use ICPSMB-YYYY-NNNN with a year from 2014 through the current Philippine year." });
        }
        if (isLegacyAdminEmail && !z.email().safeParse(adminIdentifier).success) {
            return res.status(400).json({ message: "Invalid email address." });
        }
        const user = await db.query.users.findFirst({
            where: req.body.role === "user" ? 
            and(eq(users.studentId, req.body.studentId), eq(users.role, req.body.role)) :
                isLegacyAdminEmail
                    ? and(eq(users.email, adminIdentifier.toLowerCase()), eq(users.role, "admin"), isNull(users.employeeId))
                    : and(eq(users.employeeId, adminIdentifier.toUpperCase()), eq(users.role, "admin"))
        })
        
        if(!user){
            await recordSecurityAttempt({
                deviceId,
                ipAddress: req.ip ?? req.socket.remoteAddress ?? null,
                action: "login",
                result: "failure",
            });
            return res.status(404).json({message: "User not found"});
        }
        
        const deviceRestriction = await getDeviceRestriction(user.id, deviceId, "login");
        if (deviceRestriction) {
            await recordSecurityAttempt({
                accountId: user.id,
                deviceId,
                ipAddress: req.ip ?? req.socket.remoteAddress ?? null,
                action: "login",
                result: "blocked",
            });
            return res.status(423).json({
                message: "Too many incorrect login attempts from this device.",
                restrictedUntil: deviceRestriction.restrictedUntil?.toISOString(),
            });
        }
        
        const now = new Date();
        const attemptState = {
            attempts: user.loginLastFailedAt && now.getTime() - user.loginLastFailedAt.getTime() < LOGIN_OTP_ATTEMPT_RESET_AFTER_MS
                ? user.loginFailedAttempts : 0,
        };
        
        if (usesLegacyAccountLockout && user.loginLockedUntil && user.loginLockedUntil > now) {
            return res.status(423).json({
                message: `Too many incorrect login attempts. Try again in ${getLoginAndOTPLockMinutes(user.loginFailedAttempts)} minutes.`,
                lockedUntil: user.loginLockedUntil.toISOString(),
            });
        }
        
        const isPasswordValid = await comparePassword(req.body.password, user.password);
        
        if(!isPasswordValid){
            const deviceLockedUntil = await recordDeviceFailure({
                accountId: user.id,
                deviceId,
                ipAddress: req.ip ?? req.socket.remoteAddress ?? null,
                action: "login",
            });
            if (deviceLockedUntil) {
                return res.status(423).json({
                    message: "Too many login attempts from this device. Please try again later.",
                    restrictedUntil: deviceLockedUntil.toISOString(),
                });
            }
            if (usesLegacyAccountLockout) {
                const failedAttempts = attemptState.attempts + 1;
                const lockMinutes = getLoginAndOTPLockMinutes(failedAttempts);
                
                const lockedUntil = lockMinutes ? new Date(now.getTime() + lockMinutes * 60 * 1000) : null;
                
                await db.update(users).set({
                    loginFailedAttempts: failedAttempts,
                    loginLockedUntil: lockedUntil,
                    loginLastFailedAt: now,
                }).where(eq(users.id, user.id));
                
                if (lockedUntil) {
                    return res.status(423).json({
                        message: `Too many incorrect login attempts. Try again in ${lockMinutes} minutes.`,
                        lockedUntil: lockedUntil.toISOString(),
                    });
                }
            }
            return res.status(401).json({message: "Invalid Credentials"});
        }
        
        if(user.isArchived){
            return res.status(403).json({message: "This account is archived. Please contact the administrator."});
        }
        
        await recordDeviceSuccess({
            accountId: user.id,
            deviceId,
            ipAddress: req.ip ?? req.socket.remoteAddress ?? null,
            action: "login",
        });
        
        await db.update(users).set({
            loginFailedAttempts: 0,
            loginLockedUntil: null,
            loginLastFailedAt: null
        }).where(eq(users.id, user.id));
        
        const token = await generateToken({
            id: user.id,
            username: user.username,
            email: user.email,
            role: user.role,
            isActive: user.isArchived
        });
        
        const {password, ...userWithoutPassword} = user;     
        res.cookie("token", token, cookieOptions);
        console.log(token);
        res.status(201).json({message: "Login successful", user: userWithoutPassword});
    }
    catch(e) {
        console.error("Error logging in:", e);
        res.status(500).json({message: "Internal server error"});
    }
}

export const logoutUser = async (_req: AuthenticatedRequest, res: Response) => {
    try {
        res.clearCookie("token", {
            httpOnly: true,
            secure: isProduction,
            sameSite: isProduction ? "none" : "lax",
            path: "/"
        });
        
        res.status(200).json({message: "Logout successful"});
    }
    catch (e) {
        console.error("Error logging out:", e);
        res.status(500).json({message: "Internal server error"});
    }
}

export const forgotPassword = async (req: Request, res: Response) => {
    try{
        const email = z.string().email().parse(req.body.email).toLowerCase();
        const role = z.enum(["user", "admin", "officer"]).parse(req.body.role);
        const deviceId = await prepareDeviceRequest(req, res);
        if (role === "officer") {
            const officer = await db.query.attendanceOfficers.findFirst({ where: eq(attendanceOfficers.email, email) });
            if (!officer) return res.status(404).json({ message: "User not found" });
            if (officer.isArchived) return res.status(403).json({ message: "This account is archived. Please contact the administrator." });

            const now = new Date();
            const existingOtp = await db.query.officerPasswordResetOTP.findFirst({
                where: eq(officerPasswordResetOTP.officerId, officer.id),
            });
            if (existingOtp?.lockedUntil && existingOtp.lockedUntil > now) {
                return res.status(423).json({ message: "OTP verification is temporarily locked.", lockedUntil: existingOtp.lockedUntil.toISOString() });
            }
            if (existingOtp?.resendAvailableAt && existingOtp.resendAvailableAt > now) {
                return res.status(429).json({ message: "Please wait before requesting another OTP.", resendAvailableAt: existingOtp.resendAvailableAt.toISOString() });
            }

            const token = generatePasswordResetOTP();
            const hashedToken = hashPasswordResetOTP(token);
            const delivery = await sendPasswordResetOTP(officer.email, token);
            if (delivery.rejected.some((recipient) => recipient.toLowerCase() === officer.email.toLowerCase())) {
                return res.status(500).json({ message: "Failed to send OTP" });
            }
            const expiresAt = new Date(now.getTime() + 5 * 60 * 1000);
            const resendAvailableAt = new Date(now.getTime() + 60 * 1000);
            if (existingOtp) {
                await db.update(officerPasswordResetOTP).set({
                    tokenHash: hashedToken,
                    expiresAt,
                    resendAvailableAt,
                    lockedUntil: null,
                    verifiedAt: null,
                    attempts: 0,
                    createdAt: now,
                }).where(eq(officerPasswordResetOTP.id, existingOtp.id));
            } else {
                await db.insert(officerPasswordResetOTP).values({
                    officerId: officer.id,
                    tokenHash: hashedToken,
                    expiresAt,
                    resendAvailableAt,
                });
            }
            await recordSecurityAttempt({
                deviceId,
                ipAddress: req.ip ?? req.socket.remoteAddress ?? null,
                action: "otp",
                result: "success",
            });
            return res.status(200).json({
                message: "Password reset OTP sent to email",
                resendAvailableAt: resendAvailableAt.toISOString(),
            });
        }
        const user = await db.query.users.findFirst({
            where: and(eq(users.email, email), eq(users.role, role))
        });
        
        if(!user){
            return res.status(404).json({message: "User not found"});
        }
        
        const now = new Date();
        
        if(user.isArchived){
            return res.status(403).json({message: "This account is archived. Please contact the administrator."});
        }
        
        const deviceRestriction = await getDeviceRestriction(user.id, deviceId, "otp");
        if (deviceRestriction) {
            await recordSecurityAttempt({
                accountId: user.id,
                deviceId,
                ipAddress: req.ip ?? req.socket.remoteAddress ?? null,
                action: "otp",
                result: "blocked",
            });
            return res.status(423).json({
                message: "OTP verification is temporarily locked for this device",
                lockedUntil: deviceRestriction.restrictedUntil?.toISOString(),
                restrictedUntil: deviceRestriction.restrictedUntil?.toISOString(),
            });
        }
        
        const existingOtp = await db.query.passwordResetOTP.findFirst({
            where: eq(passwordResetOTP.userEmail, user.email)
        });
        
        if (existingOtp?.resendAvailableAt && existingOtp.resendAvailableAt > now) {
            return res.status(429).json({
                message: "Please wait before requesting another OTP",
                resendAvailableAt: existingOtp.resendAvailableAt.toISOString()
            });
        }
        
        const token = generatePasswordResetOTP();
        const hashedToken = hashPasswordResetOTP(token);
        
        try {
            const result = await sendPasswordResetOTP(user.email, token);
            
            if(result.rejected.includes(user.email)){
                return res.status(500).json({message: "Failed to send OTP"});
            }
        }
        catch (e) {
            console.error("Error sending password reset OTP:", e);
            return res.status(500).json({message: "Failed to send OTP"});
        }
        
        const expiresAt = new Date(now.getTime() + 5 * 60 * 1000);
        const resendAvailableAt = new Date(now.getTime() + 60 * 1000);
        
        if (existingOtp) {
            await db.update(passwordResetOTP)
                .set({
                    tokenHash: hashedToken,
                    expiresAt,
                    resendAvailableAt,
                    lockedUntil: null,
                    createdAt: now
                })
                .where(eq(passwordResetOTP.id, existingOtp.id));
        } 
        else {
            await db.insert(passwordResetOTP).values({
                userEmail: user.email,
                tokenHash: hashedToken,
                expiresAt,
                resendAvailableAt,
                lockedUntil: null
            });
        }
        
        res.status(200).json({
            message: "Password reset OTP sent to email",
            resendAvailableAt: resendAvailableAt.toISOString()
        });
    }
    catch (e) {
        if (e instanceof z.ZodError) {
            console.error("Validation error in forgot password:", e.issues);
            return res.status(400).json({message: "Invalid request data", errors: e.issues});
        }
        console.error("Error in forgot password:", e);
        res.status(500).json({message: "Internal server error"});
    }
}

export const verifyOtp = async (req: Request, res: Response) => {
    try{
        const email = z.string().email().parse(req.body.email).toLowerCase();
        const role = z.enum(["user", "admin", "officer"]).parse(req.body.role);
        const otp = z.string().length(6).parse(req.body.otp);
        const now = new Date();
        
        const usesLegacyAccountLockout = !hasValidDeviceCookie(req);
        const deviceId = await prepareDeviceRequest(req, res);
        if (role === "officer") {
            const officer = await db.query.attendanceOfficers.findFirst({ where: eq(attendanceOfficers.email, email) });
            if (!officer) {
                await recordSecurityAttempt({ deviceId, ipAddress: req.ip ?? req.socket.remoteAddress ?? null, action: "otp", result: "failure" });
                return res.status(404).json({ message: "User not found" });
            }
            if (officer.isArchived) return res.status(403).json({ message: "This account is archived. Please contact the administrator." });
            const otpRecord = await db.query.officerPasswordResetOTP.findFirst({
                where: eq(officerPasswordResetOTP.officerId, officer.id),
            });
            if (!otpRecord) return res.status(404).json({ message: "OTP expired. Please request a new one" });
            if (otpRecord.expiresAt <= now) {
                await db.delete(officerPasswordResetOTP).where(eq(officerPasswordResetOTP.id, otpRecord.id));
                return res.status(410).json({ message: "OTP expired. Please request a new one" });
            }
            if (otpRecord.verifiedAt) return res.status(200).json({ message: "OTP confirmed. You can now reset your password." });
            if (otpRecord.lockedUntil && otpRecord.lockedUntil > now) {
                return res.status(423).json({ message: "Too many incorrect OTP attempts. Try again later.", lockedUntil: otpRecord.lockedUntil.toISOString() });
            }
            if (!verifyPasswordResetOTP(otp, otpRecord.tokenHash)) {
                const attempts = otpRecord.attempts + 1;
                const lockedUntil = attempts >= 3 ? new Date(now.getTime() + 15 * 60 * 1000) : null;
                await db.update(officerPasswordResetOTP).set({
                    attempts: lockedUntil ? 0 : attempts,
                    lockedUntil,
                }).where(eq(officerPasswordResetOTP.id, otpRecord.id));
                await recordSecurityAttempt({ deviceId, ipAddress: req.ip ?? req.socket.remoteAddress ?? null, action: "otp", result: "failure" });
                return res.status(lockedUntil ? 423 : 401).json({
                    message: lockedUntil ? "Too many incorrect OTP attempts. Try again later." : "Invalid OTP",
                    attemptsRemaining: lockedUntil ? 0 : 3 - attempts,
                    ...(lockedUntil ? { lockedUntil: lockedUntil.toISOString() } : {}),
                });
            }
            await db.update(officerPasswordResetOTP).set({
                verifiedAt: now,
                attempts: 0,
                lockedUntil: null,
            }).where(eq(officerPasswordResetOTP.id, otpRecord.id));
            await recordSecurityAttempt({ deviceId, ipAddress: req.ip ?? req.socket.remoteAddress ?? null, action: "otp", result: "success" });
            return res.status(200).json({ message: "OTP confirmed. You can now reset your password." });
        }
        
        const user = await db.query.users.findFirst({
            where: and(eq(users.email, email), eq(users.role, role))
        });
        
        if(!user){
            await recordSecurityAttempt({
                deviceId,
                ipAddress: req.ip ?? req.socket.remoteAddress ?? null,
                action: "otp",
                result: "failure",
            });
            return res.status(404).json({message: "User not found"});
        }
        
        const deviceRestriction = await getDeviceRestriction(user.id, deviceId, "otp");
        if (deviceRestriction) {
            await recordSecurityAttempt({
                accountId: user.id,
                deviceId,
                ipAddress: req.ip ?? req.socket.remoteAddress ?? null,
                action: "otp",
                result: "blocked",
            });
            return res.status(423).json({
                message: "Too many incorrect OTP attempts from this device.",
                lockedUntil: deviceRestriction.restrictedUntil?.toISOString(),
                restrictedUntil: deviceRestriction.restrictedUntil?.toISOString(),
            });
        }
        
        const attemptState = {
            attempts: user.otpLastAttemptAt && now.getTime() - user.otpLastAttemptAt.getTime() < LOGIN_OTP_ATTEMPT_RESET_AFTER_MS
            ? user.otpAttempts : 0,
        };
        if (attemptState.attempts === 0 && (
            user.otpAttempts !== 0 ||
            user.otpLockedUntil ||
            user.otpLastAttemptAt
        ) && user.otpLastAttemptAt && now.getTime() - user.otpLastAttemptAt.getTime() >= LOGIN_OTP_ATTEMPT_RESET_AFTER_MS) {
            await db.update(users).set({
                otpAttempts: 0,
                otpLockedUntil: null,
                otpLastAttemptAt: null,
            }).where(eq(users.id, user.id));
            user.otpAttempts = 0;
            user.otpLockedUntil = null;
        }
        
        if (usesLegacyAccountLockout && user.otpLockedUntil && user.otpLockedUntil > now) {
            return res.status(423).json({
                message: `Too many incorrect otp attempts. Try again in ${getLoginAndOTPLockMinutes(user.otpAttempts)} minutes.`,
                lockedUntil: user.otpLockedUntil.toISOString(),
            });
        }
        
        if(!user){
            return res.status(404).json({message: "User not found"});
        }
        
        if(user.isArchived){
            return res.status(403).json({message: "This account is archived. Please contact the administrator."});
        }
        
        const otpRecord = await db.query.passwordResetOTP.findFirst({
            where: eq(passwordResetOTP.userEmail, email)
        });
        
        if(!otpRecord){
            return res.status(404).json({message: "OTP expired. Please request a new one"});
        }
        
        let userOtpAttempts = attemptState.attempts;
        
        if (otpRecord.expiresAt <= now) {
            await db.delete(passwordResetOTP).where(eq(passwordResetOTP.id, otpRecord.id));
            return res.status(410).json({message: "OTP expired. Please request a new one"});
        }
        
        const isOtpValid = verifyPasswordResetOTP(otp, otpRecord.tokenHash);
        
        if(!isOtpValid){
            const failedAttempts = userOtpAttempts + 1;
            const deviceLockedUntil = await recordDeviceFailure({
                accountId: user.id,
                deviceId,
                ipAddress: req.ip ?? req.socket.remoteAddress ?? null,
                action: "otp",
            });
            if (deviceLockedUntil) {
                return res.status(423).json({
                    message: "Too many otp attempts from this device. Please try again later.",
                    restrictedUntil: deviceLockedUntil.toISOString(),
                });
            }
            if (usesLegacyAccountLockout) {
                const failedAttempts = attemptState.attempts + 1;
                const lockMinutes = getLoginAndOTPLockMinutes(failedAttempts);
                
                const lockedUntil = lockMinutes ? new Date(now.getTime() + lockMinutes * 60 * 1000) : null;
                
                await db.update(users).set({
                    otpAttempts: failedAttempts,
                    otpLockedUntil: lockedUntil,
                    otpLastAttemptAt: now,
                }).where(eq(users.id, user.id));
                
                if (lockedUntil) {
                    return res.status(423).json({
                        message: `Too many incorrect otp attempts. Try again in ${lockMinutes} minutes.`,
                        lockedUntil: lockedUntil.toISOString(),
                    });
                }
            }
            return res.status(401).json({message: "Invalid OTP", attemptsRemaining: failedAttempts >= 3 ? 0 : 3 - failedAttempts});
        }
        
        if(user.isArchived){
            return res.status(403).json({message: "This account is archived. Please contact the administrator."});
        }
        
        await recordDeviceSuccess({
            accountId: user.id,
            deviceId,
            ipAddress: req.ip ?? req.socket.remoteAddress ?? null,
            action: "otp",
        });
        
        await db.update(users).set({
            otpAttempts: 0,
            otpLockedUntil: null,
            otpLastAttemptAt: null
        }).where(eq(users.id, user.id));
        
        await db.update(passwordResetOTP).set({ verifiedAt: now }).where(eq(passwordResetOTP.userEmail, email)).execute();
        
        res.status(200).json({message: "OTP confirmed. You can now reset your password."});
    } 
    catch (e) {
        if (e instanceof z.ZodError) {
            console.error("Validation error in confirm OTP:", e.issues);
            return res.status(400).json({message: "Invalid request data", errors: e.issues});
        }
        console.error("Error in confirm OTP:", e);
        res.status(500).json({message: "Internal server error"});
    }
}

export const getOtpStatus = async (req: Request, res: Response) => {
    try {
        const email = z.string().email().parse(req.query.email).toLowerCase();
        const role = z.enum(["user", "admin", "officer"]).parse(req.query.role);
        const deviceId = await prepareDeviceRequest(req, res);
        if (role === "officer") {
            const officer = await db.query.attendanceOfficers.findFirst({ where: eq(attendanceOfficers.email, email) });
            if (!officer) return res.status(404).json({ message: "User not found" });
            if (officer.isArchived) return res.status(403).json({ message: "This account is archived. Please contact the administrator." });
            const otpRecord = await db.query.officerPasswordResetOTP.findFirst({
                where: eq(officerPasswordResetOTP.officerId, officer.id),
            });
            if (!otpRecord) return res.status(404).json({ message: "OTP not found" });
            if (otpRecord.expiresAt <= new Date()) {
                await db.delete(officerPasswordResetOTP).where(eq(officerPasswordResetOTP.id, otpRecord.id));
                return res.status(410).json({ message: "OTP expired. Please request a new one" });
            }
            return res.status(200).json({
                expiresAt: otpRecord.expiresAt.toISOString(),
                resendAvailableAt: otpRecord.resendAvailableAt?.toISOString() ?? null,
                lockedUntil: otpRecord.lockedUntil?.toISOString() ?? null,
                restrictedUntil: otpRecord.lockedUntil?.toISOString() ?? null,
                verified: Boolean(otpRecord.verifiedAt),
            });
        }
        const user = await db.query.users.findFirst({
            where: and(eq(users.email, email), eq(users.role, role))
        });
        
        if (!user) {
            return res.status(404).json({message: "User not found"});
        }
        
        const otpRecord = await db.query.passwordResetOTP.findFirst({
            where: eq(passwordResetOTP.userEmail, email)
        });
        
        if (!otpRecord) {
            return res.status(404).json({message: "OTP not found"});
        }
        
        const now = new Date();
        if (otpRecord.expiresAt <= now) {
            await db.delete(passwordResetOTP).where(eq(passwordResetOTP.id, otpRecord.id));
            return res.status(410).json({message: "OTP expired. Please request a new one"});
        }
        
        const deviceRestriction = await getDeviceRestriction(user.id, deviceId, "otp");
        const restrictedUntil = deviceRestriction?.restrictedUntil && deviceRestriction.restrictedUntil > now
            ? deviceRestriction.restrictedUntil.toISOString()
            : null;
        
        res.status(200).json({
            expiresAt: otpRecord.expiresAt.toISOString(),
            resendAvailableAt: otpRecord.resendAvailableAt?.toISOString() ?? null,
            lockedUntil: restrictedUntil,
            restrictedUntil,
            verified: Boolean(otpRecord.verifiedAt),
        });
    }
    catch (e) {
        if (e instanceof z.ZodError) {
            return res.status(400).json({message: "Invalid request data", errors: e.issues});
        }
        console.error("Error fetching OTP status:", e);
        res.status(500).json({message: "Internal server error"});
    }
}
