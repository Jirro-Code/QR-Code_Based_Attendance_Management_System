import { useMemo, useState } from "react";
import { Archive, ArchiveRestore, ArrowLeft, UserPen, Plus, RotateCcw, UserRoundX } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Navbar } from "../../../components/Navbar";
import { SearchBar } from "../../../components/SearchBar";
import { OfficerBulkActionCard } from "../../../components/cards/ArchiveCards/OfficerBulkActionCard";
import { useCurrentUser } from "../../../hooks/useCurrentUser";
import { useOfficerManagement } from "../../../hooks/useOfficerManagement";
import type { AttendanceOfficer, OfficerFormData } from "../../../services/officers";
import type { User } from "../../../services/users";
import { ManagementTable } from "../../../components/tables/ManagementTable";
import { joinName } from "../../../utils/names";

const emptyForm = { username: "", firstName: "", middleName: "", lastName: "", email: "", employeeId: "", password: "" };

const isValidEmployeeId = (value: string) => /^ICPSMB-\d{4}-\d{4}$/.test(value);

const FieldError = ({ message }: { message?: string }) =>
    message ? <span className="mt-1 block text-xs font-normal text-red-600">{message}</span> : null;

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

    const activeError = formError || error;
    const fieldError = (...labels: string[]) =>
        labels.some((label) => activeError?.toLowerCase().includes(label.toLowerCase())) ? activeError : undefined;

    const updateField = (field: keyof typeof emptyForm, value: string) => {
        setFormError("");
        setForm((current) => ({ ...current, [field]: value }));
    };

    const openCreate = () => {
        setEditingOfficer(null);
        setForm(emptyForm);
        setFormError("");
        setShowForm(true);
    };

    const openEdit = (officer: AttendanceOfficer) => {
        setEditingOfficer(officer);
        setForm({ username: officer.username, firstName: officer.firstName, middleName: officer.middleName || "", lastName: officer.lastName, email: officer.email, employeeId: officer.employeeId, password: "" });
        setFormError("");
        setShowForm(true);
    };

    const toggleSelected = (id: string) => {
        setSelectedIds((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
    };

    const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setFormError("");

        const firstName = form.firstName.trim();
        const middleName = form.middleName.trim();
        const lastName = form.lastName.trim();
        const fullName = joinName({ firstName, middleName, lastName });

        if (!editingOfficer || fullName !== editingOfficer.username) {
            if (!firstName) {
                setFormError("First name is required.");
                return;
            }
            if (!lastName) {
                setFormError("Last name is required.");
                return;
            }
        }

        const email = form.email.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            setFormError("Invalid email format.");
            return;
        }

        const employeeId = form.employeeId.trim().toUpperCase();
        if (!isValidEmployeeId(employeeId)) {
            setFormError("Employee ID must be in the format ICPSMB-2025-0000.");
            return;
        }
        if (!editingOfficer && form.password.length < 6) {
            setFormError("Password must contain at least 6 characters.");
            return;
        }
        if (editingOfficer && form.password && form.password.length < 6) {
            setFormError("Password must contain at least 6 characters.");
            return;
        }
        const payload: OfficerFormData = {
            username: fullName,
            firstName,
            middleName,
            lastName,
            email,
            employeeId,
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
                        {!archived && <button onClick={openCreate} className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"><Plus size={17} /> Add officer</button>}
                        <button onClick={() => { setArchived((value) => !value); setSelectedIds([]); }} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                            {archived ? "Active officers" : "Archived officers"}
                        </button>
                    </div>
                </div>

                {(error || notice) && !showForm && <p role={error ? "alert" : "status"} className={`mt-5 rounded-lg border px-4 py-3 text-sm ${error ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{error || notice}</p>}

                {selectedCount > 1 && <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3">
                    <p className="text-sm font-medium text-blue-900">{selectionText}</p>
                    <div className="flex gap-2">
                        <button onClick={() => setSelectedIds([])} className="rounded-md border border-blue-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700">Clear selection</button>
                        <button onClick={() => { setError(""); setPendingArchive(true); }} disabled={busy} className={`inline-flex items-center gap-2 rounded-md ${archived ? "bg-emerald-900" : "bg-red-700"} px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50`}>
                            {archived ? <RotateCcw size={15} /> : <UserRoundX size={15} />}{actionLabel}
                        </button>
                    </div>
                </div>}

                <section className="mt-6">
                    {isLoading ? <p className="p-8 text-center text-sm text-slate-500">Loading attendance officers...</p> : officers.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">No officers match this search.</p> : (
                        <ManagementTable minWidth="min-w-[880px]" headers={<tr className={`${archived ? "bg-gray-500" : "bg-blue-900"} text-gray-100`}>
                            <th className="px-4 py-3"><input type="checkbox" aria-label="Select all officers" checked={allSelected} onChange={(event) => setSelectedIds(event.target.checked ? officers.map(({ id }) => id) : [])} /></th>
                            <th className="px-4 py-3">Officer</th>
                            <th className="px-4 py-3">Employee ID</th>
                            <th className="px-4 py-3">Assigned events</th>
                            <th className="px-4 py-3">Actions</th>
                        </tr>}>
                            {officers.map((officer) => (
                                <tr key={officer.id} onClick={() => openEdit(officer)} className="cursor-pointer">
                                    <td className="px-4 py-4" onClick={(event) => event.stopPropagation()}><input type="checkbox" aria-label={`Select ${officer.username}`} checked={selectedIds.includes(officer.id)} onChange={() => toggleSelected(officer.id)} /></td>
                                    <td className="px-4 py-4"><p className="font-semibold text-slate-900">{officer.username}</p><p className="mt-1 text-slate-500">{officer.email}</p></td>
                                    <td className="px-4 py-4 font-medium text-slate-700">{officer.employeeId}</td>
                                    <td className="px-4 py-4 text-slate-700">{officer.assignedEventCount ?? 0}</td>
                                    <td className="px-4 py-4" onClick={(event) => event.stopPropagation()}>
                                        <div className="flex gap-2">
                                            <button aria-label={`Edit ${officer.username}`} onClick={() => openEdit(officer)} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 font-medium text-blue-800 hover:bg-slate-50"><UserPen size={15} /></button>
                                            <button aria-label={`${archived ? "Restore" : "Archive"} ${officer.username}`} onClick={() => { setSelectedIds([officer.id]); setError(""); setPendingArchive(true); }} disabled={busy} className={`inline-flex items-center gap-1.5 rounded-md ${archived ? "bg-emerald-900" : "bg-red-700"} px-3 py-1.5 font-medium text-white disabled:opacity-50`}>{archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}</button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </ManagementTable>
                    )}
                </section>
            </main>

            {showForm && <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowForm(false); }}>
                <section role="dialog" aria-modal="true" aria-labelledby="officer-form-title" className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl">
                    <h2 id="officer-form-title" className="text-xl font-bold text-blue-900">{editingOfficer ? "Edit attendance officer" : "Create attendance officer"}</h2>
                    {activeError && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{activeError}</p>}
                    <form noValidate onSubmit={(event) => void handleSave(event)} className="mt-5 space-y-4">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <label className="block text-sm font-medium text-slate-800">First Name
                                <input maxLength={100} value={form.firstName} placeholder="First" onChange={(event) => updateField("firstName", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2.5 font-normal" />
                                <FieldError message={fieldError("first name")} />
                            </label>
                            <label className="block text-sm font-medium text-slate-800">Middle Name (optional)
                                <input maxLength={100} value={form.middleName} placeholder="Middle" onChange={(event) => updateField("middleName", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2.5 font-normal" />
                            </label>
                            <label className="block text-sm font-medium text-slate-800">Last Name
                                <input maxLength={100} value={form.lastName} placeholder="Last" onChange={(event) => updateField("lastName", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2.5 font-normal" />
                                <FieldError message={fieldError("last name")} />
                            </label>
                        </div>
                        <p className="text-xs text-slate-500">Saved as: {joinName(form) || "-"}</p>
                        <label className="block text-sm font-medium text-slate-800">Email
                            <input type="email" value={form.email} placeholder="john.doe@example.com" onChange={(event) => updateField("email", event.target.value.replace(/\s/g, ""))} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2.5 font-normal" />
                            <FieldError message={fieldError("email")} />
                        </label>
                        <label className="block text-sm font-medium text-slate-800">Employee ID
                            <input maxLength={16} placeholder="ICPSMB-2025-0000" value={form.employeeId} onChange={(event) => updateField("employeeId", event.target.value.replace(/\s/g, "").toUpperCase())} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2.5 font-normal" />
                            <FieldError message={fieldError("employee id")} />
                        </label>
                        <label className="block text-sm font-medium text-slate-800">{editingOfficer ? "New password (optional)" : "Password"}
                            <input type="password" placeholder="Password" autoComplete="new-password" value={form.password} onChange={(event) => updateField("password", event.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2.5 font-normal" />
                            <FieldError message={fieldError("password")} />
                        </label>
                        <div className="flex justify-end gap-3 pt-2">
                            <button type="button" onClick={() => setShowForm(false)} disabled={busy} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">Cancel</button>
                            <button type="submit" disabled={busy} className="rounded-lg bg-blue-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saving..." : editingOfficer ? "Save changes" : "Create officer"}</button>
                        </div>
                    </form>
                </section>
            </div>}

            {pendingArchive && <OfficerBulkActionCard count={selectedIds.length} username={selectedIds.length === 1 ? officers.find((o) => o.id === selectedIds[0])?.username : undefined} archived={archived} busy={busy} error={error} onClose={() => setPendingArchive(false)} onConfirm={() => void confirmArchive()} />}
        </div>
    );
};