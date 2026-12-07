import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ExternalLink, RefreshCw, Search, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Navbar } from "../../components/Navbar";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { ApiError } from "../../services/error";
import {
    approveApplication,
    deleteRejectedApplication,
    getApplication,
    getApplications,
    rejectApplication,
    retryRejectionEmail,
    type ApplicationRecord,
    type ApplicationStatus,
    type ApplicationType,
} from "../../services/applications";
import type { User } from "../../services/users";

const statusClass: Record<ApplicationStatus, string> = {
    pending: "bg-amber-100 text-amber-800",
    approved: "bg-emerald-100 text-emerald-800",
    rejected: "bg-red-100 text-red-800",
};

const formatDateTime = (dateString: string) => {
    return new Date(dateString).toLocaleString("en-PH", {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
    });
}

const ApplicationsPage = ({ type }: { type: ApplicationType }) => {
    const navigate = useNavigate();
    const [adminData, setAdminData] = useState<Partial<User>>({ role: "admin" });
    const [applications, setApplications] = useState<ApplicationRecord[]>([]);
    const [status, setStatus] = useState<ApplicationStatus | "all">("all");
    const [search, setSearch] = useState("");
    const [selected, setSelected] = useState<ApplicationRecord | null>(null);
    const [isLoadingDetails, setIsLoadingDetails] = useState(false);
    const [largeImage, setLargeImage] = useState<"profile" | "id" | null>(null);
    const [loading, setLoading] = useState(true);
    const [busyId, setBusyId] = useState("");
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    useCurrentUser("/admin-login", setAdminData);

    const refresh = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const result = await getApplications(type, status, search.trim());
            setApplications(result.applications);
        } catch (requestError) {
            setError(requestError instanceof ApiError ? requestError.message : "Unable to load applications.");
        } finally {
            setLoading(false);
        }
    }, [type, status, search]);

    useEffect(() => {
        const timer = window.setTimeout(() => void refresh(), search ? 250 : 0);
        return () => window.clearTimeout(timer);
    }, [refresh, search]);

    const openDetails = async (application: ApplicationRecord) => {
        setSelected(application);
        setIsLoadingDetails(true);
        setError("");
        try {
            const result = await getApplication(type, application.id);
            setSelected(result.application);
        } catch (requestError) {
            setError(requestError instanceof ApiError ? requestError.message : "Unable to load application details.");
        } finally {
            setIsLoadingDetails(false);
        }
    };

    const runAction = async (application: ApplicationRecord, action: "approve" | "reject" | "delete" | "retry") => {
        setError("");
        setNotice("");
        if (action === "approve" && !window.confirm(`Approve ${application.completeName}'s application and create their account?`)) return;
        if (action === "delete" && !window.confirm(`Permanently delete ${application.completeName}'s rejected application and both uploaded images? This cannot be undone.`)) return;

        let rejectionReason = "";
        if (action === "reject") {
            const reason = window.prompt(`Enter a specific rejection reason for ${application.completeName}:`);
            if (reason === null) return;
            rejectionReason = reason.trim();
            if (!rejectionReason) {
                setError("A rejection reason is required.");
                return;
            }
            if (!window.confirm(`Reject this application with the reason: "${rejectionReason}"?`)) return;
        }

        setBusyId(application.id);
        try {
            if (action === "approve") await approveApplication(type, application.id);
            let notificationFailed = false;
            if (action === "reject") {
                const response = await rejectApplication(type, application.id, rejectionReason);
                const result = await response.json() as { notificationStatus?: string };
                notificationFailed = result.notificationStatus === "failed";
            }
            if (action === "delete") await deleteRejectedApplication(type, application.id);
            if (action === "retry") await retryRejectionEmail(type, application.id);
            setNotice(action === "reject"
                ? notificationFailed
                    ? "Application rejected, but its email failed. Use Retry email to try again."
                    : "Application rejected and the applicant was notified."
                : action === "retry"
                    ? "Rejection email sent."
                    : action === "delete"
                        ? "Rejected application and ID picture deleted."
                        : "Application approved and account created.");
            if (selected?.id === application.id) setSelected(null);
            await refresh();
        } catch (requestError) {
            setError(requestError instanceof ApiError ? requestError.message : "The requested action could not be completed.");
        } finally {
            setBusyId("");
        }
    };

    const title = type === "student" ? "Student Applications" : "Admin Applications";

    return (
        <div className="min-h-screen bg-slate-100">
            <Navbar dashPath="/admin-dashboard" profilePath="/admin-profile" user={adminData} />
            <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
                <button onClick={() => navigate("/admin-dashboard")} className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950">
                    <ArrowLeft size={17} /> Admin dashboard
                </button>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-slate-950">{title}</h1>
                        <p className="mt-2 text-sm text-slate-600">Search, review submitted information, and manage application decisions.</p>
                    </div>
                    <div className="flex flex-col gap-3 sm:flex-row">
                        <label className="relative">
                            <span className="sr-only">Search applications</span>
                            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-slate-600 sm:w-72"
                                placeholder="Search name, email, ID..."
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                            />
                        </label>
                        <label>
                            <span className="sr-only">Filter by application status</span>
                            <select className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm" value={status} onChange={(event) => setStatus(event.target.value as ApplicationStatus | "all")}>
                                <option value="all">All statuses</option>
                                <option value="pending">Pending</option>
                                <option value="approved">Approved</option>
                                <option value="rejected">Rejected</option>
                            </select>
                        </label>
                    </div>
                </div>

                {error && <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
                {notice && <p role="status" className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

                <section className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    {loading ? (
                        <p className="p-8 text-center text-sm text-slate-500">Loading applications...</p>
                    ) : applications.length === 0 ? (
                        <p className="p-8 text-center text-sm text-slate-500">No applications match this search.</p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-190 text-left text-sm">
                                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                                    <tr>
                                        <th className="px-5 py-3">Applicant</th>
                                        {type === "admin" && <th className="px-5 py-3">Username</th>}
                                        {type === "student" && <th className="px-5 py-3">Student ID</th>}
                                        <th className="px-5 py-3">Submitted</th>
                                        <th className="px-5 py-3">Status</th>
                                        <th className="px-5 py-3">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {applications.map((application) => (
                                        <tr key={application.id} className="align-middle">
                                            <td className="px-5 py-4">
                                                <p className="font-semibold text-slate-900">{application.completeName}</p>
                                                <p className="mt-1 text-slate-500">{application.email}</p>
                                            </td>
                                            {type === "admin" && <td className="px-5 py-4 text-slate-700">{application.username}</td>}
                                            {type === "student" && <td className="px-5 py-4 text-slate-700">{application.studentId}</td>}
                                            <td className="px-5 py-4 text-slate-600">{formatDateTime(application.submittedAt)}</td>
                                            <td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${statusClass[application.status]}`}>{application.status}</span></td>
                                            <td className="px-5 py-4">
                                                <div className="flex flex-wrap gap-2">
                                                    <button onClick={() => void openDetails(application)} className="rounded-md border border-slate-300 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50">Details</button>
                                                    {application.status === "pending" && <>
                                                        <button disabled={busyId === application.id} onClick={() => void runAction(application, "approve")} className="rounded-md bg-emerald-700 px-2.5 py-1.5 font-medium text-white hover:bg-emerald-800 disabled:opacity-50">Approve</button>
                                                        <button disabled={busyId === application.id} onClick={() => void runAction(application, "reject")} className="rounded-md bg-red-700 px-2.5 py-1.5 font-medium text-white hover:bg-red-800 disabled:opacity-50">Reject</button>
                                                    </>}
                                                    {application.status === "rejected" && <>
                                                        {application.rejectionEmailStatus !== "sent" && <button title="Retry rejection email" disabled={busyId === application.id} onClick={() => void runAction(application, "retry")} className="rounded-md border border-slate-300 p-1.5 text-slate-700 hover:bg-slate-50 disabled:opacity-50"><RefreshCw size={16} /></button>}
                                                        <button title="Delete rejected application" disabled={busyId === application.id} onClick={() => void runAction(application, "delete")} className="rounded-md border border-red-200 p-1.5 text-red-700 hover:bg-red-50 disabled:opacity-50"><Trash2 size={16} /></button>
                                                    </>}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            </main>

            {selected && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" onMouseDown={(event) => {
                    if (event.target === event.currentTarget) setSelected(null);
                }}>
                    <section role="dialog" aria-modal="true" aria-labelledby="application-detail-title" className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-7">
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <h2 id="application-detail-title" className="text-2xl font-bold text-slate-950">Application details</h2>
                                <p className="mt-1 text-sm text-slate-500">Submitted {formatDateTime(selected.submittedAt)}</p>
                            </div>
                            <button onClick={() => setSelected(null)} className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100">Close</button>
                        </div>
                        {isLoadingDetails ? <p className="py-8 text-center text-slate-500">Loading details...</p> : (
                            <>
                                <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <div><dt className="text-xs font-semibold uppercase text-slate-500">Complete name</dt><dd className="mt-1 break-words">{selected.completeName}</dd></div>
                                    <div><dt className="text-xs font-semibold uppercase text-slate-500">Email</dt><dd className="mt-1 break-words">{selected.email}</dd></div>
                                    {type === "admin" && <div><dt className="text-xs font-semibold uppercase text-slate-500">Username</dt><dd className="mt-1 break-words">{selected.username}</dd></div>}
                                    {type === "student" && <>
                                        <div><dt className="text-xs font-semibold uppercase text-slate-500">LRN</dt><dd className="mt-1">{selected.studentLRN}</dd></div>
                                        <div><dt className="text-xs font-semibold uppercase text-slate-500">Student ID</dt><dd className="mt-1">{selected.studentId}</dd></div>
                                        <div><dt className="text-xs font-semibold uppercase text-slate-500">Strand</dt><dd className="mt-1">{selected.studentStrand}</dd></div>
                                        <div><dt className="text-xs font-semibold uppercase text-slate-500">Section</dt><dd className="mt-1">{selected.studentSection}</dd></div>
                                    </>}
                                    <div><dt className="text-xs font-semibold uppercase text-slate-500">Status</dt><dd className="mt-1 capitalize">{selected.status}</dd></div>
                                    {selected.reviewedAt && <div><dt className="text-xs font-semibold uppercase text-slate-500">Reviewed</dt><dd className="mt-1">{formatDateTime(selected.reviewedAt)}</dd></div>}
                                    {selected.rejectedAt && <div><dt className="text-xs font-semibold uppercase text-slate-500">Rejected</dt><dd className="mt-1">{formatDateTime(selected.rejectedAt)}</dd></div>}
                                    {selected.rejectedAt && <div className="sm:col-span-2"><dt className="text-xs font-semibold uppercase text-slate-500">Rejection reason</dt><dd className="mt-1 whitespace-pre-wrap">{selected.rejectionReason}</dd></div>}
                                    {selected.status === "rejected" && <div className="sm:col-span-2">
                                        <dt className="text-xs font-semibold uppercase text-slate-500">Rejection email</dt>
                                        <dd className="mt-1 text-sm">Status: {selected.rejectionEmailStatus}; attempts: {selected.rejectionEmailAttempts}; sent: {formatDateTime(selected.rejectionEmailSentAt!)}</dd>
                                        {selected.rejectionEmailLastError && <dd className="mt-1 text-sm text-red-700">{selected.rejectionEmailLastError}</dd>}
                                    </div>}
                                </dl>
                                <div className="mt-6 grid gap-6 sm:grid-cols-2">
                                    <div>
                                        <h3 className="text-sm font-semibold text-slate-800">2x2 profile picture</h3>
                                        {selected.profilePictureUrl ? (
                                            <button onClick={() => setLargeImage("profile")} className="group relative mt-2 block aspect-square w-56 max-w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                                                <img src={selected.profilePictureUrl} alt={`${selected.completeName} profile picture`} className="h-full w-full object-contain" />
                                                <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-black/70 px-2 py-1 text-xs text-white"><ExternalLink size={13} /> Enlarge</span>
                                            </button>
                                        ) : <p className="mt-2 text-sm text-amber-700">No profile picture was saved with this legacy application.</p>}
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-semibold text-slate-800">Actual ID picture</h3>
                                        <button onClick={() => setLargeImage("id")} className="group relative mt-2 block max-h-80 max-w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                                            <img src={selected.idPictureUrl} alt={`${selected.completeName} ID picture`} className="max-h-80 max-w-full object-contain" />
                                            <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-black/70 px-2 py-1 text-xs text-white"><ExternalLink size={13} /> Enlarge</span>
                                        </button>
                                    </div>
                                </div>
                                <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
                                    {selected.status === "pending" && <>
                                        <button disabled={busyId === selected.id} onClick={() => void runAction(selected, "reject")} className="rounded-lg border border-red-200 px-4 py-2 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">Reject</button>
                                        <button disabled={busyId === selected.id} onClick={() => void runAction(selected, "approve")} className="rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">Approve</button>
                                    </>}
                                    {selected.status === "rejected" && <>
                                        {selected.rejectionEmailStatus !== "sent" && <button disabled={busyId === selected.id} onClick={() => void runAction(selected, "retry")} className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Retry email</button>}
                                        <button disabled={busyId === selected.id} onClick={() => void runAction(selected, "delete")} className="rounded-lg bg-red-700 px-4 py-2 font-semibold text-white hover:bg-red-800 disabled:opacity-50">Delete permanently</button>
                                    </>}
                                </div>
                            </>
                        )}
                    </section>
                </div>
            )}
            {largeImage && selected && (
                <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-4" onClick={() => setLargeImage(null)}>
                    <img
                        src={largeImage === "profile" ? selected.profilePictureUrl ?? undefined : selected.idPictureUrl}
                        alt={`${selected.completeName} ${largeImage === "profile" ? "profile" : "ID"} picture enlarged`}
                        className={largeImage === "profile" ? "aspect-square max-h-full max-w-full object-contain" : "max-h-full max-w-full object-contain"}
                    />
                </div>
            )}
        </div>
    );
};

export const StudentApplicationsPage = () => <ApplicationsPage type="student" />;
export const AdminApplicationsPage = () => <ApplicationsPage type="admin" />;
