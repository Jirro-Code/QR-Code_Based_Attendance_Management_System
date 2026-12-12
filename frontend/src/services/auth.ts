import { apiFetch } from "./http";

export type LoginPayload =
    | { role: "admin"; employeeId: string; password: string }
    | { role: "user"; studentId: string; password: string };

export const login = async (payload: LoginPayload) => {
    const request = () => apiFetch("/auth/login", {
        method: "POST",
        body: JSON.stringify(payload),
    });
    
    
    try {
        const response = await request();
        return response.json().catch(() => null);
    }
    catch (error) {
        if (!(error instanceof TypeError)) throw error;
        await new Promise((resolve) => window.setTimeout(resolve, 500));
        const response = await request();
        return response.json().catch(() => null);
    }
}

export const logout = async (path: string) => {
    try{
        await apiFetch("/auth/logout", {
            method: "POST"
        });
        window.location.href = path;
    }
    catch(e){
        console.error("Error during logout:", e);
        alert("An error occurred during logout. Please try again.");
    }
}

export const forgotPassword = async (email: string, role: "user" | "admin" | "officer") => {
    const response = await apiFetch("/auth/forgotPassword", {
        method: "POST",
        body: JSON.stringify({ email, role })
    });
    return response.json().catch(() => null);
}

export const verifyOtp = async (email: string, role: "user" | "admin" | "officer", otp: string) => {
    const response = await apiFetch("/auth/verifyOtp", {
        method: "POST",
        body: JSON.stringify({ email, role, otp })
    });
    return response.json().catch(() => null);
}

export const getOtpStatus = async (email: string, role: "user" | "admin" | "officer") => {
    const response = await apiFetch(`/auth/otpStatus?email=${encodeURIComponent(email)}&role=${role}`, {
        method: "GET"
    });
    return response.json().catch(() => null);
}