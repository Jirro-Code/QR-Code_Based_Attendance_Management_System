import { useState } from "react";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Navbar } from "../../components/Navbar";
import { ManagementTable } from "../../components/tables/ManagementTable";
import { SearchBar } from "../../components/SearchBar";
import { ApplicationApprovalCard } from "../../components/cards/ApplicationCards/ApplicationApprovalCard";
import { ApplicationRejectionCard } from "../../components/cards/ApplicationCards/ApplicationRejectionCard";
import { ApplicationBulkActionCard } from "../../components/cards/ApplicationCards/ApplicationBulkActionCard";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { useApplicants } from "../../hooks/useApplicants";
import type { ApplicationRecord, ApplicationType } from "../../services/applications";
import type { User } from "../../services/users";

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
    const [search, setSearch] = useState("");
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [selected, setSelected] = useState<ApplicationRecord | null>(null);
    const [isLoadingDetails, setIsLoadingDetails] = useState(false);
    const [largeImage, setLargeImage] = useState<"profile" | "id" | null>(null);
    const [pendingDecision, setPendingDecision] = useState<{
        action: "approve" | "reject";
        application: ApplicationRecord;
    } | null>(null);
    const [pendingBulkAction, setPendingBulkAction] = useState<"approve" | "reject" | null>(null);
    const {
        applications,
        loading,
        busyId,
        error,
        notice,
        loadDetails,
        performAction,
        performBulkAction,
        clearError,
    } = useApplicants(type, "pending", search);

    useCurrentUser("/admin-login", setAdminData);

    const openDetails = async (application: ApplicationRecord) => {
        setSelected(application);
        setIsLoadingDetails(true);
        clearError();
        try {
            const result = await loadDetails(application.id);
            if (result) setSelected(result);
        } finally {
            setIsLoadingDetails(false);
        }
    };

    const runAction = (application: ApplicationRecord, action: "approve" | "reject") => {
        clearError();
        setPendingDecision({ action, application });
    };

    const confirmDecision = async (reason?: string) => {
        if (!pendingDecision) return false;
        const succeeded = await performAction(pendingDecision.application, pendingDecision.action, reason);
        if (succeeded) {
            if (selected?.id === pendingDecision.application.id) setSelected(null);
            setPendingDecision(null);
        }
        return succeeded;
    };

    const visibleSelected = applications.filter((application) => selectedIds.has(application.id));
    const allVisibleSelected = applications.length > 0 && visibleSelected.length === applications.length;
    const toggleAllVisible = () => setSelectedIds((previous) => {
        const next = new Set(previous);
        if (allVisibleSelected) applications.forEach((application) => next.delete(application.id));
        else applications.forEach((application) => next.add(application.id));
        return next;
    });
    const confirmBulkAction = async (reason?: string) => {
        if (!pendingBulkAction) return false;
        const succeeded = await performBulkAction(visibleSelected, pendingBulkAction, reason);
        if (succeeded) {
            setSelectedIds(new Set());
            setPendingBulkAction(null);
        }
        return succeeded;
    };

    const title = type === "student" ? "Student Applications" : "Admin Applications";

    return (
        <div className="min-h-screen bg-slate-100">
            <Navbar dashPath="/admin-dashboard" profilePath="/admin-profile" user={adminData} />
            <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
                <button onClick={() => navigate("/admin-dashboard")} className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950">
                    <ArrowLeft size={17} /> Admin dashboard
                </button>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-slate-950">{title}</h1>
                        <p className="mt-2 text-sm text-slate-600">Search and review applications awaiting a decision.</p>
                    </div>
                    <div className="flex flex-col gap-3 sm:flex-row">
                        <div className="w-full sm:w-80">
                            <SearchBar
                                handleSearch={() => undefined}
                                searchQuery={search}
                                setSearchQuery={setSearch}
                                isOnSearch={search.length > 0}
                                handleClearSearch={() => setSearch("")}
                                placeholder="Search name, email, ID..."
                                showSubmit={false}
                            />
                        </div>
                    </div>
                </div>

                {error && !pendingDecision && !pendingBulkAction && <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
                {notice && <p role="status" className={`mt-5 rounded-lg border px-4 py-3 text-sm ${notice.kind === "warning" ? "border-amber-200 bg-amber-50 text-amber-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{notice.message}</p>}

                {visibleSelected.length > 0 && <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3">
                    <p className="text-sm font-medium text-blue-900">{visibleSelected.length} application(s) selected</p>
                    <div className="flex gap-2">
                        <button disabled={busyId !== null} onClick={() => setPendingBulkAction("approve")} className="rounded-md bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Approve selected</button>
                        <button disabled={busyId !== null} onClick={() => setPendingBulkAction("reject")} className="rounded-md bg-red-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Reject selected</button>
                    </div>
                </div>}

                <section className="mt-6">
                    {loading ? (
                        <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Loading applications...</p>
                    ) : applications.length === 0 ? (
                        <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">No applications match this search.</p>
                    ) : (
                        <ManagementTable
                            minWidth="min-w-[760px]"
                            headers={<tr className="bg-blue-900 text-gray-100">
                                <th className="px-5 py-3"><input type="checkbox" aria-label="Select all visible applications" checked={allVisibleSelected} onChange={toggleAllVisible} disabled={busyId !== null} /></th>
                                <th className="px-5 py-3">Applicant</th>
                                {type === "admin" && <th className="px-5 py-3">Employee ID</th>}
                                {type === "student" && <th className="px-5 py-3">Student ID</th>}
                                <th className="px-5 py-3">Submitted</th>
                                <th className="px-5 py-3">Actions</th>
                            </tr>}
                        >
                            {applications.map((application) => (
                                <tr key={application.id} className="align-middle">
                                    <td className="px-5 py-4"><input type="checkbox" aria-label={`Select ${application.username}`} checked={selectedIds.has(application.id)} onChange={(event) => setSelectedIds((previous) => {
                                        const next = new Set(previous);
                                        if (event.target.checked) next.add(application.id);
                                        else next.delete(application.id);
                                        return next;
                                    })} disabled={busyId !== null} /></td>
                                    <td className="px-5 py-4">
                                        <p className="font-semibold text-slate-900">{application.username}</p>
                                        <p className="mt-1 text-slate-500">{application.email}</p>
                                    </td>
                                    {type === "admin" && <td className="px-5 py-4 text-slate-700">{application.employeeId}</td>}
                                    {type === "student" && <td className="px-5 py-4 text-slate-700">{application.studentId}</td>}
                                    <td className="px-5 py-4 text-slate-600">{formatDateTime(application.submittedAt)}</td>
                                    <td className="px-5 py-4">
                                        <div className="flex flex-wrap gap-2">
                                            <button onClick={() => void openDetails(application)} className="rounded-md border border-slate-300 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50">Details</button>
                                            <button disabled={busyId !== null} onClick={() => void runAction(application, "approve")} className="rounded-md bg-emerald-700 px-2.5 py-1.5 font-medium text-white hover:bg-emerald-800 disabled:opacity-50">Approve</button>
                                            <button disabled={busyId !== null} onClick={() => void runAction(application, "reject")} className="rounded-md bg-red-700 px-2.5 py-1.5 font-medium text-white hover:bg-red-800 disabled:opacity-50">Reject</button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </ManagementTable>
                    )}
                </section>
            </main>

            {selected && (
                <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 p-4" onMouseDown={(event) => {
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
                                    <div><dt className="text-xs font-semibold uppercase text-slate-500">Username</dt><dd className="mt-1 wrap-break-word">{selected.username}</dd></div>
                                    <div><dt className="text-xs font-semibold uppercase text-slate-500">Email</dt><dd className="mt-1 wrap-break-word">{selected.email}</dd></div>
                                    {type === "admin" && <div><dt className="text-xs font-semibold uppercase text-slate-500">Employee ID</dt><dd className="mt-1 wrap-break-word">{selected.employeeId}</dd></div>}
                                    {type === "student" && <>
                                        <div><dt className="text-xs font-semibold uppercase text-slate-500">LRN</dt><dd className="mt-1">{selected.studentLRN}</dd></div>
                                        <div><dt className="text-xs font-semibold uppercase text-slate-500">Student ID</dt><dd className="mt-1">{selected.studentId}</dd></div>
                                        <div><dt className="text-xs font-semibold uppercase text-slate-500">Strand</dt><dd className="mt-1">{selected.studentStrand}</dd></div>
                                        <div><dt className="text-xs font-semibold uppercase text-slate-500">Section</dt><dd className="mt-1">{selected.studentSection}</dd></div>
                                    </>}
                                </dl>
                                <div className="mt-6 grid gap-6 sm:grid-cols-2">
                                    <div>
                                        <h3 className="text-sm font-semibold text-slate-800">2x2 profile picture</h3>
                                        {selected.profilePictureUrl ? (
                                            <button onClick={() => setLargeImage("profile")} className="group relative mt-2 block aspect-square w-56 max-w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                                                <img src={selected.profilePictureUrl} alt={`${selected.username} profile picture`} className="h-full w-full object-contain" />
                                                <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-black/70 px-2 py-1 text-xs text-white"><ExternalLink size={13} /> Enlarge</span>
                                            </button>
                                        ) : <p className="mt-2 text-sm text-amber-700">No profile picture was saved with this legacy application.</p>}
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-semibold text-slate-800">Actual ID picture</h3>
                                        {selected.idPictureUrl ? <button onClick={() => setLargeImage("id")} className="group relative mt-2 block max-h-80 max-w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                                            <img src={selected.idPictureUrl} alt={`${selected.username} ID picture`} className="max-h-80 max-w-full object-contain" />
                                            <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-black/70 px-2 py-1 text-xs text-white"><ExternalLink size={13} /> Enlarge</span>
                                        </button> : <p className="mt-2 text-sm text-amber-700">No ID picture is available.</p>}
                                    </div>
                                </div>
                                <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
                                    <button disabled={busyId !== null} onClick={() => void runAction(selected, "reject")} className="rounded-lg border border-red-200 px-4 py-2 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">Reject</button>
                                    <button disabled={busyId !== null} onClick={() => void runAction(selected, "approve")} className="rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">Approve</button>
                                </div>
                            </>
                        )}
                    </section>
                </div>
            )}
            {pendingDecision?.action === "approve" && (
                <ApplicationApprovalCard
                    applicantName={pendingDecision.application.username}
                    applicationType={type === "student" ? "student" : "admin"}
                    isSubmitting={busyId === pendingDecision.application.id}
                    error={error}
                    onConfirm={() => confirmDecision()}
                    onClose={() => {
                        if (busyId === null) {
                            clearError();
                            setPendingDecision(null);
                        }
                    }}
                />
            )}
            {pendingDecision?.action === "reject" && (
                <ApplicationRejectionCard
                    applicantName={pendingDecision.application.username}
                    applicationType={type === "student" ? "student" : "admin"}
                    isSubmitting={busyId === pendingDecision.application.id}
                    error={error}
                    onConfirm={(reason) => confirmDecision(reason)}
                    onClose={() => {
                        if (busyId === null) {
                            clearError();
                            setPendingDecision(null);
                        }
                    }}
                />
            )}
            {pendingBulkAction && <ApplicationBulkActionCard
                action={pendingBulkAction}
                count={visibleSelected.length}
                isSubmitting={busyId !== null}
                error={error}
                onConfirm={confirmBulkAction}
                onClose={() => {
                    if (busyId === null) {
                        clearError();
                        setPendingBulkAction(null);
                    }
                }}
            />}
            {largeImage && selected && (
                <div className="fixed inset-0 z-70 flex items-center justify-center bg-black/90 p-4" onClick={() => setLargeImage(null)}>
                    <img
                        src={largeImage === "profile" ? selected.profilePictureUrl ?? undefined : selected.idPictureUrl ?? undefined}
                        alt={`${selected.username} ${largeImage === "profile" ? "profile" : "ID"} picture enlarged`}
                        className={largeImage === "profile" ? "aspect-square max-h-full max-w-full object-contain" : "max-h-full max-w-full object-contain"}
                    />
                </div>
            )}
        </div>
    );
};

export const StudentApplicationsPage = () => <ApplicationsPage type="student" />;
export const AdminApplicationsPage = () => <ApplicationsPage type="admin" />;
