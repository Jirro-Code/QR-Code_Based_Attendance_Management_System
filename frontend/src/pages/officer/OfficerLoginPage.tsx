import { useState } from "react";
import { CircleAlert, Eye, EyeOff } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import icp from "../../assets/icp.png";
import { useOfficerLogin } from "../../hooks/useOfficerLogin";
import { Input } from "../../components/Input/Input.tsx";
import { NotificationCard } from "../../components/cards/NotificationCard";

export const OfficerLoginPage = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const { error, isLoading, login } = useOfficerLogin();
    const [employeeId, setEmployeeId] = useState("");
    const [password, setPassword] = useState("");
    const [isHidden, setIsHidden] = useState(false);
    const reason = location.state?.reason ?? new URLSearchParams(location.search).get("reason");
    const [notify, setNotify] = useState(!!location.state?.notify || reason === "unauthorized" || reason === "cookies-disabled");
    const form = { employeeId, password };
    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.name === "employeeId") setEmployeeId(e.target.value.toUpperCase());
        else if (e.target.name === "password") setPassword(e.target.value);
    };

    const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        void login(employeeId.trim(), password);
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
            <div className="grid grid-cols-1 md:grid-cols-2 w-full max-w-170 relative bg-white shadow-md rounded-2xl overflow-hidden">
                
                <div className="bg-blue-800 p-6 flex items-center justify-center md:max-w-76 md:min-h-80">
                    <div className="flex flex-col gap-1 items-center justify-center py-1 md:py-5">
                        <img src={icp} alt="Logo" className="w-16 h-16 sm:w-20 sm:h-20 md:w-27 md:h-27" />
                        <h1 className="text-xl sm:text-2xl font-bold text-white text-center">AttendScan</h1>
                    </div>
                </div>
                
                <div className="flex flex-col w-full justify-center p-6 sm:p-8 md:pl-0">                    
                    <div className="mb-5">
                        <h2 className="text-2xl sm:text-3xl font-bold text-gray-800">Login</h2>
                        <p className="text-gray-500 mt-2">Welcome back, Officer!</p>
                    </div>
                    
                    <form onSubmit={handleSubmit} className="w-full">
                        <div className="mb-2">
                            <Input label="Employee ID" id="employeeId" type="text" placeholder="ICPSMB-2025-0000" onChange={handleChange} name="employeeId" value={form.employeeId} error={error?.includes("Employee ID") || error?.includes("User not found") || error?.includes("email") || error?.includes("Bad")? error : undefined} />
                        </div>
                        
                        <div className="mb-2 relative">
                            <Input label="Password" id="password" type={isHidden ? "password" : "text"} placeholder="Password" onChange={handleChange} name="password" value={form.password} error={error?.includes("Credentials") || error?.includes("Password") ? error : undefined} />
                            <button type="button" onClick={() => setIsHidden(!isHidden)} className="absolute right-3 top-9 text-gray-500 hover:text-gray-600 focus:outline-none bg-none">
                                {isHidden ? <EyeOff size={"20"} /> : <Eye size={"20"} />}
                            </button>
                            {error && (<span className="absolute w-full min-w-0 -bottom-8 left-0 flex items-center gap-1 text-red-600 text-[10px]"><CircleAlert size={12} /><u>{error}</u></span>)}
                        </div>
                        <button type="submit" className="bg-blue-800 w-full text-white py-3 px-4 rounded-lg font-medium mt-6 hover:bg-blue-900 transition-colors" disabled={isLoading}> {isLoading ? "Logging in..." : "Log In"}</button>
                        <p className="text-sm text-gray-500 mt-4">Forgot your password? <button type="button" onClick={() => navigate("/forgot-password", { state: { isAdmin: true } })} className="text-blue-500 hover:underline">Click here</button></p>
                        <p className="mt-2 text-sm text-gray-500">Make sure you have enabled cookies in your browser settings.</p>
                    </form>
                </div>
            </div>
            {notify && <NotificationCard
                title={reason === "cookies-disabled" ? "Cookies Disabled" : reason === "unauthorized" ? "Unauthorized" : "Password Reset"}
                message={reason === "cookies-disabled"
                    ? "Cookies are disabled or unavailable in your browser. Enable cookies to continue."
                    : reason === "unauthorized"
                        ? "Your session expired or is no longer authorized. Please log in again."
                        : "You have successfully reset your password."}
                onClose={() => { setNotify(false); navigate(location.pathname, { replace: true, state: {} }); }}
            />}
        </div>
    );
};
