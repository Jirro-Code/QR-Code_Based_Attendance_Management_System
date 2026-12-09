import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Navbar } from "./Navbar.tsx";

type HeaderProps = {
    title: string;
    path: string;
}

export const Header = ({ title, path }: HeaderProps) => {
    const navigate = useNavigate();
    const isAdmin = path.startsWith("/admin") || path.startsWith("/manage") || path.startsWith("/create")
        || path.startsWith("/archived") || path === "/scanner";
    const dashPath = isAdmin ? "/admin-dashboard" : "/student-dashboard";
    const profilePath = isAdmin ? "/admin-profile" : "/student-profile";

    return(
        <>
            <Navbar dashPath={dashPath} profilePath={profilePath} />
            <header className="mx-auto max-w-7xl px-4 pt-5 sm:px-6">
                <button
                    onClick={() => navigate(dashPath)}
                    aria-label={`Back from ${title} to ${isAdmin ? "admin" : "student"} dashboard`}
                    className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950"
                >
                    <ArrowLeft size={17} /> {isAdmin ? "Admin" : "Student"} dashboard
                </button>
                <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-950">{title}</h1>
            </header>
        </>
    )
}