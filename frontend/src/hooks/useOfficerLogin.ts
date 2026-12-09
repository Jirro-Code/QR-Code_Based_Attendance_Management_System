import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { loginOfficer } from "../services/officers";

export const useOfficerLogin = () => {
    const navigate = useNavigate();
    const [error, setError] = useState("");
    const [isLoading, setIsLoading] = useState(false);

    const login = async (employeeId: string, password: string) => {
        setError("");
        setIsLoading(true);
        try {
            await loginOfficer(employeeId, password);
            navigate("/officer-dashboard", { replace: true });
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Unable to log in.");
        } finally {
            setIsLoading(false);
        }
    };

    return { error, isLoading, login };
};
