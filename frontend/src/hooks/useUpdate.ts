import { useCallback } from "react";
import { forgotPassword, getOtpStatus, logout, verifyOtp } from "../services/auth.ts";
import { changePassword, getPasswordChangeStatus as fetchPasswordChangeStatus, updateUser, updateUserPassword, verifyCurrentPassword, type User } from "../services/users.ts";
import { updateEvent, type Event } from "../services/events.ts";
import { ApiError } from "../services/error.ts";
import { updateAttendance } from "../services/attendance.ts";

export const useUpdate = () => {
    const changeUserPassword = async (currentPassword: string, newPassword: string, setError: React.Dispatch<React.SetStateAction<string>>) => {
        try {
            return await changePassword(currentPassword, newPassword);
        }
        catch (e) {
            if (e instanceof ApiError) {
                setError(e.message);
            } else {
                setError("Failed to change password.");
                console.error("Error changing password:", e);
            }
            throw e;
        }
    };
    const getPasswordChangeStatus = useCallback(async () => fetchPasswordChangeStatus(), []);
    const useVerifyCurrentPassword = async (currentPassword: string, setError: React.Dispatch<React.SetStateAction<string>>) => {
        try {
            return await verifyCurrentPassword(currentPassword);
        }
        catch (e) {
            if (e instanceof ApiError) {
                setError(e.message);
            } else {
                setError("Failed to verify your old password.");
                console.error("Error verifying current password:", e);
            }
            throw e;
        }
    };
    
    const useUpdateUser = async (data: User, setError: React.Dispatch<React.SetStateAction<string>>) => {
        try {
            const responseData = await updateUser(data.id, data);
            return responseData.user;
        } 
        catch (e) {
            if (e instanceof ApiError) {
                if (e.status === 400) {
                    setError(e.message || "Bad request. Please check your input and try again.");
                }
                if (e.status === 401) {
                    alert("Unauthorized. Redirecting to login.");
                    await logout("/admin-login");
                }
                if (e.status === 403) {
                    setError(e.message || "Access denied. You do not have permission to perform this action.");
                } 
                if (e.status === 404) {
                    setError(e.message || "User not found.");
                }
                if (e.status === 429) {
                    setError(e.message || "Please wait before requesting another OTP.");
                }
                if (e.status === 409) {
                    setError(e.message || "Conflict. The email, student ID, or LRN may already be in use.");
                }
                if (e.status >= 500) {
                    alert("Server error. Please try again later.");
                    setError("Server error. Please try again later.");
                }
                throw e;
            }
            alert("Something went wrong. Please try again later.");
            setError("Failed to update data.");
            console.error("Error updating data:", e);
            throw e;
        }
    }
    
    const useUpdateEvent = async (data: Partial<Event>, setError: React.Dispatch<React.SetStateAction<string>>) => {
        try {
            if (!data.id) {
                const error = new Error("Event ID is required.");
                setError(error.message);
                throw error;
            }
            const responseData = await updateEvent(data.id, data);
            return responseData.event;
        } 
        catch (e) {
            if (e instanceof ApiError) {
                if (e.status === 400) {
                    setError(e.message || "Bad request. Please check your input and try again.");
                }
                if (e.status === 401) {
                    alert("Unauthorized. Redirecting to login.");
                    await logout("/admin-login");
                }
                if (e.status === 403) {
                    setError(e.message || "Access denied. You do not have permission to perform this action.");
                }
                if (e.status === 404) {
                    setError(e.message || "Event not found.");
                } 
                if (e.status >= 500) {
                    alert("Server error. Please try again later.");
                    setError("Server error. Please try again later.");
                }
                throw e;
            }
            alert("Something went wrong. Please try again later.");
            setError("Failed to update data.");
            console.error("Error updating data:", e);
            throw e;
        }
    }
    
    const useUpdateAttendance = async (attendanceId: string, isLate: boolean, setError: React.Dispatch<React.SetStateAction<string>>) => {
        try {
            const responseData = await updateAttendance(attendanceId, isLate);
            return responseData.attendance;
        }
        catch (e) {
            if (e instanceof ApiError) {
                if (e.status === 401) {
                    alert("Unauthorized. Redirecting to login.");
                    await logout("/admin-login");
                }
                if (e.status === 403) {
                    setError(e.message || "Access denied. You do not have permission to perform this action.");
                }
                if (e.status === 404) {
                    setError(e.message || "Attendance record not found.");
                }
                if (e.status >= 500) {
                    alert("Server error. Please try again later.");
                    setError("Server error. Please try again later.");
                }
                throw e;
            }
            alert("Something went wrong. Please try again later.");
            setError("Failed to update data.");
            console.error("Error updating data:", e);
            throw e;
        }
    }
    
    const useForgotPassword = async (email: string, role: "user" | "admin" | "officer", setError: React.Dispatch<React.SetStateAction<string>>) => {
        try {
            const responseData = await forgotPassword(email, role);
            return responseData;
        }
        catch (e) {
            if (e instanceof ApiError) {
                if (e.status === 400) {
                    setError(e.message || "Bad request. Please check your input and try again.");
                }
                if (e.status === 403) {
                    setError(e.message || "This account is archived. Please contact the administrator.");
                }
                if (e.status === 404) {
                    setError(e.message || "User not found.");
                }
                if (e.status === 429) {
                    setError(e.message || "Please wait before requesting another OTP.");
                }
                if (e.status >= 500) {
                    setError("Email service error. Please try again later.");
                }
                throw e;
            }
            alert("Something went wrong. Please try again later.");
            setError("Failed to send password reset email.");
            console.error("Error sending password reset email:", e);
            throw e;
        }
    }
    
    const useVerifyOtp = async (email: string, role: "user" | "admin" | "officer", otp: string, setError: React.Dispatch<React.SetStateAction<string>>) => {
        try {
            const responseData = await verifyOtp(email, role, otp);
            return responseData;
        }
        catch (e) {
            if (e instanceof ApiError) {
                if (e.status === 400) {
                    setError(e.message || "Bad request. Please check your input and try again.");
                }
                if (e.status === 401) {
                    setError(e.message || "Invalid OTP. Please try again.");
                }
                if (e.status === 410) {
                    setError(e.message || "OTP expired. Please request a new one.");
                }
                if (e.status === 423) {
                    setError(e.message || "OTP verification is temporarily locked.");
                }
                if (e.status === 404) {
                    setError(e.message || "User or OTP not found.");
                }
                if (e.status >= 500) {
                    setError("Server error. Please try again later.");
                }
                throw e;
            }
            alert("Something went wrong. Please try again later.");
            setError("Failed to verify OTP.");
            console.error("Error verifying OTP:", e);
            throw e;
        }
    }
    
    const useGetOtpStatus = async (email: string, role: "user" | "admin" | "officer") => {
        return await getOtpStatus(email, role);
    }
    
    const useResetPassword = async (email: string, newPassword: string, role: "user" | "admin" | "officer", setError: React.Dispatch<React.SetStateAction<string>>) => {
        try {
            const responseData = await updateUserPassword(email, newPassword, role);
            return responseData;
        }
        catch (e) {
            if (e instanceof ApiError) {
                if (e.status === 400) {
                    setError(e.message || "Bad request. Please check your input and try again.");
                }
                if (e.status === 403) {
                    setError(e.message || "This account is archived. Please contact the administrator.");
                }
                if (e.status === 404) {
                    setError(e.message || "User not found.");
                }
                if (e.status >= 500) {
                    setError("Server error. Please try again later.");
                }
                throw e;
            }
            alert("Something went wrong. Please try again later.");
            setError("Failed to reset password.");
            console.error("Error resetting password:", e);
            throw e;
        }
    }
    
    return { changeUserPassword, getPasswordChangeStatus, useVerifyCurrentPassword, useUpdateUser, useUpdateEvent, useUpdateAttendance, useForgotPassword, useVerifyOtp, useGetOtpStatus, useResetPassword };
}