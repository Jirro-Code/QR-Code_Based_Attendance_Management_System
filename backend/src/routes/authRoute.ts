import { Router } from "express";
import { loginUser, logoutUser, forgotPassword, verifyOtp, getOtpStatus } from "../controllers/authController.ts";
import { loginAttendanceOfficer } from "../controllers/officersController.ts";
import { validateBody } from "../middlewares/validation.ts";
import z from "zod";

const router = Router();


const loginSchema = z.discriminatedUnion("role", [
    z.object({
        role: z.literal("user"),
        password: z.string().min(6, "Password must be at least 6 characters long"),
        studentId: z.string().length(13, "Student ID must be exactly 13 characters long")
    }),
    z.object({
        role: z.literal("admin"),
        password: z.string().min(6, "Password must be at least 6 characters long"),
        employeeId: z.string().trim().min(1, "Employee ID is required")
    })
]);

const forgotPasswordSchema = z.object({
    email: z.string().email("Invalid email address"),
    role: z.enum(["user", "admin", "officer"])
});

const verifyOtpSchema = z.object({
    email: z.string().email("Invalid email address"),
    role: z.enum(["user", "admin", "officer"]),
    otp: z.string().length(6, "OTP must be exactly 6 digits long")
});


router.post("/login", validateBody(loginSchema), loginUser);
router.post("/officer/login", validateBody(z.object({
    employeeId: z.string().regex(/^ICPSMB-\d{4}-\d{4}$/, "Invalid Employee ID format."),
    password: z.string().min(1, "Password is required"),
})), loginAttendanceOfficer);
router.post("/logout", logoutUser);
router.post("/forgotPassword", validateBody(forgotPasswordSchema), forgotPassword);
router.post("/verifyOtp", validateBody(verifyOtpSchema), verifyOtp);
router.get("/otpStatus", getOtpStatus);

export default router;