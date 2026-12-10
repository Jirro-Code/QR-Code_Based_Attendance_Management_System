import { useMemo, useState } from "react";
import { ArrowLeft, Pencil, Plus, RotateCcw, UserRoundX } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Navbar } from "../../../components/Navbar";
import { SearchBar } from "../../../components/SearchBar";
import { OfficerBulkActionCard } from "../../../components/cards/ArchiveCards/OfficerBulkActionCard";
import { useCurrentUser } from "../../../hooks/useCurrentUser";
import { useOfficerManagement } from "../../../hooks/useOfficerManagement";
import type { AttendanceOfficer, OfficerFormData } from "../../../services/officers";
import type { User } from "../../../services/users";
import { ManagementTable } from "../../../components/tables/ManagementTable";

const emptyForm = { fullName: "", email: "", employeeId: "", password: "" };

const isValidEmployeeId = (value: string) => {
    const match = /^(\d{4})-\d{4}-ICP$/.exec(value);
    if (!match) return false;
    const phtYear = Number(new Intl.DateTimeFormat("en", { timeZone: "Asia/Manila", year: "numeric" }).format(new Date()));
    return Number(match[1]) >= 2014 && Number(match[1]) <= phtYear;
};

export const OfficerManagementPage = () => {
    const navigate = useNavigate();
    const [adminData, setAdminData] = useState<Partial<User>>({ role: "admin" });
    const [archived, setArchived] = useState(false);
    const [search, setSearch] = useState("");
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [pendingArchive, setPendingArchive] = useState(false);
    const [editingOfficer, setEditingOfficer] = useState<AttendanceOfficer | null>(null);
    const [showForm, setShowForm] = useState(false);
    const [form, setForm] = useState(emptyForm);
    const [formError, setFormError] = useState("");
    const { officers, isLoading, busy, error, notice, setError, save, changeArchiveStatus } = useOfficerManagement(archived, search);

    useCurrentUser("/admin-login", setAdminData);

    const allSelected = officers.length > 0 && officers.every(({ id }) => selectedIds.includes(id));
    const selectedCount = selectedIds.length;
    const actionLabel = archived ? "Restore selected" : "Archive selected";

    const openCreate = () => {
        setEditingOfficer(null);
        setForm(emptyForm);
        setFormError("");
        setShowForm(true);
    };

    const openEdit = (officer: AttendanceOfficer) => {
        setEditingOfficer(officer);
        setForm({ fullName: officer.fullName, email: officer.email, employeeId: officer.employeeId, password: "" });
        setFormError("");
        setShowForm(true);
    };

    const toggleSelected = (id: string) => {
        setSelectedIds((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
    };

    const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setFormError("");
        if (!isValidEmployeeId(form.employeeId)) {
            setFormError("Employee ID must use YYYY-NNNN-ICP with a year from 2014 through the current Philippine year.");
            return;
        }
        if (!editingOfficer && form.password.length < 6) {
            setFormError("Password must contain at least 6 characters.");
            return;
        }
        const payload: OfficerFormData = {
            fullName: form.fullName.trim(),
            email: form.email.trim(),
            employeeId: form.employeeId.trim(),
            ...(form.password ? { password: form.password } : {}),
        };
        if (await save(payload, editingOfficer ?? undefined)) setShowForm(false);
    };

    const confirmArchive = async () => {
        if (await changeArchiveStatus(selectedIds)) {
            setSelectedIds([]);
            setPendingArchive(false);
        }
    };

    const selectionText = useMemo(() => selectedCount === 1 ? "1 selected" : `${selectedCount} selected`, [selectedCount]);

    return (
        <div className="min-h-screen bg-slate-100">
            <Navbar dashPath="/admin-dashboard" profilePath="/admin-profile" user={adminData} />
            <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
                <button onClick={() => navigate("/admin-dashboard")} className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950">
                    <ArrowLeft size={17} /> Admin dashboard
                </button>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-slate-950">{archived ? "Archived Attendance Officers" : "Attendance Officers"}</h1>
                        <p className="mt-2 text-sm text-slate-600">Create accounts, manage Employee IDs, and control event assignments.</p>
                    </div>
                    <div className="flex flex-col gap-3 sm:flex-row">
                        <div className="w-full sm:w-80">
                            <SearchBar handleSearch={() => undefined} searchQuery={search} setSearchQuery={(value) => { setSearch(value); setSelectedIds([]); }} isOnSearch={search.length > 0} handleClearSearch={() => { setSearch(""); setSelectedIds([]); }} placeholder="Search name, email, Employee ID..." showSubmit={false} />
                        </div>
                        <button onClick={() => { setArchived((value) => !value); setSelectedIds([]); }} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                            {archived ? "Active officers" : "Archived officers"}
                        </button>
                        {!archived && <button onClick={openCreate} className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"><Plus size={17} /> Add officer</button>}
                    </div>
                </div>

                {(error || notice) && <p role={error ? "alert" : "status"} className={`mt-5 rounded-lg border px-4 py-3 text-sm ${error ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{error || notice}</p>}

                {selectedCount > 0 && <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3">
                    <p className="text-sm font-medium text-blue-900">{selectionText}</p>
                    <div className="flex gap-2">
                        <button onClick={() => setSelectedIds([])} className="rounded-md border border-blue-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700">Clear selection</button>
                        <button onClick={() => { setError(""); setPendingArchive(true); }} disabled={busy} className="inline-flex items-center gap-2 rounded-md bg-blue-900 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50">
                            {archived ? <RotateCcw size={15} /> : <UserRoundX size={15} />}{actionLabel}
                        </button>
                    </div>
                </div>}

                <section className="mt-6">
                    {isLoading ? <p className="p-8 text-center text-sm text-slate-500">Loading attendance officers...</p> : officers.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">No officers match this search.</p> : (
                        <ManagementTable minWidth="min-w-[880px]" headers={<tr>
                            <th className="px-4 py-3"><input type="checkbox" aria-label="Select all officers" checked={allSelected} onChange={(event) => setSelectedIds(event.target.checked ? officers.map(({ id }) => id) : [])} /></th>
                            <th className="px-4 py-3">Officer</th>
                            <th className="px-4 py-3">Employee ID</th>
                            <th className="px-4 py-3">Assigned events</th>
                            <th className="px-4 py-3">Actions</th>
                        </tr>}>
                            {officers.map((officer) => (
                                <tr key={officer.id}>
                                    <td className="px-4 py-4"><input type="checkbox" aria-label={`Select ${officer.fullName}`} checked={selectedIds.includes(officer.id)} onChange={() => toggleSelected(officer.id)} /></td>
                                    <td className="px-4 py-4"><p className="font-semibold text-slate-900">{officer.fullName}</p><p className="mt-1 text-slate-500">{officer.email}</p></td>
                                    <td className="px-4 py-4 font-medium text-slate-700">{officer.employeeId}</td>
                                    <td className="px-4 py-4 text-slate-700">{officer.assignedEventCount ?? 0}</td>
                                    <td className="px-4 py-4"><button onClick={() => openEdit(officer)} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"><Pencil size={14} /> Edit</button></td>
                                </tr>
                            ))}
                        </ManagementTable>
                    )}
                </section>
            </main>

            {showForm && <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowForm(false); }}>
                <section role="dialog" aria-modal="true" aria-labelledby="officer-form-title" className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl">
                    <h2 id="officer-form-title" className="text-xl font-bold text-slate-950">{editingOfficer ? "Edit attendance officer" : "Create attendance officer"}</h2>
                    <p className="mt-1 text-sm text-slate-600">Employee ID format: YYYY-NNNN-ICP (2014 through current year).</p>
                    {(formError || error) && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{formError || error}</p>}
                    <form onSubmit={(event) => void handleSave(event)} className="mt-5 space-y-4">
                        <label className="block text-sm font-medium text-slate-800">Full name
                            <input required minLength={2} maxLength={255} value={form.fullName} placeholder="John Doe" onChange={(event) => setForm((value) => ({ ...value, fullName: event.target.value }))} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2.5 font-normal" />
                        </label>
                        <label className="block text-sm font-medium text-slate-800">Email
                            <input required type="email" value={form.email} placeholder="john.doe@example.com" onChange={(event) => setForm((value) => ({ ...value, email: event.target.value }))} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2.5 font-normal" />
                        </label>
                        <label className="block text-sm font-medium text-slate-800">Employee ID
                            <input required maxLength={13} placeholder="2026-1234-ICP" value={form.employeeId} onChange={(event) => setForm((value) => ({ ...value, employeeId: event.target.value.toUpperCase() }))} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2.5 font-normal" />
                        </label>
                        <label className="block text-sm font-medium text-slate-800">{editingOfficer ? "New password (optional)" : "Password"}
                            <input required={!editingOfficer} minLength={6} type="password" placeholder="Password" autoComplete="new-password" value={form.password} onChange={(event) => setForm((value) => ({ ...value, password: event.target.value }))} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2.5 font-normal" />
                        </label>
                        <div className="flex justify-end gap-3 pt-2">
                            <button type="button" onClick={() => setShowForm(false)} disabled={busy} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">Cancel</button>
                            <button type="submit" disabled={busy} className="rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saving..." : editingOfficer ? "Save changes" : "Create officer"}</button>
                        </div>
                    </form>
                </section>
            </div>}

            {pendingArchive && <OfficerBulkActionCard count={selectedIds.length} archived={archived} busy={busy} error={error} onClose={() => setPendingArchive(false)} onConfirm={() => void confirmArchive()} />}
        </div>
    );
};
