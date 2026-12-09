import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import icp from "../../assets/icp.png";
import { useOfficerLogin } from "../../hooks/useOfficerLogin";

export const OfficerLoginPage = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const { error, isLoading, login } = useOfficerLogin();
    const [employeeId, setEmployeeId] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const notice = location.state?.reason === "cookies-disabled"
        ? "Enable cookies in your browser to continue."
        : location.state?.reason && location.state.reason !== "unauthorized"
            ? String(location.state.reason)
            : "";

    const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        void login(employeeId.trim(), password);
    };

    return (
        <main className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
            <div className="grid w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-lg md:grid-cols-[240px_1fr]">
                <div className="flex flex-col items-center justify-center bg-blue-900 p-7 text-white">
                    <img src={icp} alt="AttendScan" className="h-24 w-24" />
                    <h1 className="mt-3 text-2xl font-bold">AttendScan</h1>
                    <p className="mt-1 text-sm text-blue-100">Attendance Officer</p>
                </div>
                <div className="p-6 sm:p-9">
                    <h2 className="text-2xl font-bold text-slate-900">Officer sign in</h2>
                    <p className="mt-2 text-sm text-slate-600">Use the officer account provided by your administrator.</p>
                    {notice && <p role="status" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">{notice}</p>}
                    {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
                    <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                        <label className="block text-sm font-medium text-slate-800" htmlFor="officer-employee-id">
                            Employee ID
                            <input id="officer-employee-id" type="text" autoComplete="username" placeholder="YYYY-NNNN-ICP" required value={employeeId} onChange={(event) => setEmployeeId(event.target.value.toUpperCase())} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2.5 font-normal focus:border-blue-700 focus:outline-none focus:ring-1 focus:ring-blue-700" />
                        </label>
                        <label className="relative block text-sm font-medium text-slate-800" htmlFor="officer-password">
                            Password
                            <input id="officer-password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2.5 pr-11 font-normal focus:border-blue-700 focus:outline-none focus:ring-1 focus:ring-blue-700" />
                            <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((value) => !value)} className="absolute right-3 top-8 text-slate-500">
                                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </label>
                        <button type="submit" disabled={isLoading} className="w-full rounded-lg bg-blue-900 px-4 py-3 font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60">
                            {isLoading ? "Signing in..." : "Sign in"}
                        </button>
                        <p className="text-center text-sm text-slate-600">Forgot your password? <button type="button" onClick={() => navigate("/forgot-password", { state: { isOfficer: true } })} className="font-medium text-blue-700 hover:underline">Reset it here</button></p>
                    </form>
                </div>
            </div>
        </main>
    );
};
