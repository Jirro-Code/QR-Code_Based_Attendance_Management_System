import { useEffect, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getOfficerSelf } from "../services/officers";
import { canUseCookies } from "./CookieConsent";

export const OfficerProtectedRoute = ({ children }: { children: ReactNode }) => {
    const location = useLocation();
    const navigate = useNavigate();
    const [authorized, setAuthorized] = useState(false);

    useEffect(() => {
        let active = true;
        const redirect = (reason: string) => {
            if (!active) return;
            navigate("/officer-login", {
                replace: true,
                state: { reason },
            });
        };
        if (!canUseCookies()) {
            redirect("cookies-disabled");
            return () => { active = false; };
        }
        getOfficerSelf()
            .then(() => { if (active) setAuthorized(true); })
            .catch((error: unknown) => redirect(error instanceof Error ? error.message : "unauthorized"));
        return () => { active = false; };
    }, [location.pathname, navigate]);

    if (!authorized) return <div className="min-h-screen bg-slate-100" aria-busy="true" />;
    return children;
};
