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
            
            <button onClick={() => navigate("/admin-dashboard")} className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950">
                <ArrowLeft size={17} /> Admin dashboard
            </button>
        </>
    )
}