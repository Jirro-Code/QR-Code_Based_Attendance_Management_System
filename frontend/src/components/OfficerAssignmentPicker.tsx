import { useState } from "react";
import { useOfficerCandidates } from "../hooks/useOfficerCandidates";

type OfficerAssignmentPickerProps = {
    selectedIds: string[];
    onChange: (ids: string[]) => void;
    disabled?: boolean;
};

export const OfficerAssignmentPicker = ({ selectedIds, onChange, disabled = false }: OfficerAssignmentPickerProps) => {
    const [search, setSearch] = useState("");
    const { officers, isLoading, error } = useOfficerCandidates(search);

    const toggle = (id: string) => {
        onChange(selectedIds.includes(id)
            ? selectedIds.filter((selectedId) => selectedId !== id)
            : [...selectedIds, id]);
    };

    return (
        <section className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h3 className="text-sm font-semibold text-slate-900">Attendance officers</h3>
                    <p className="text-xs text-slate-500">Selected officers can access this event one hour before it starts, in Philippine time.</p>
                </div>
                <p className="text-xs font-medium text-slate-600">{selectedIds.length} selected</p>
            </div>
            <label className="mt-3 block text-xs font-medium text-slate-600">
                Search active officers
                <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} disabled={disabled} placeholder="Name, email, or Employee ID" className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-normal" />
            </label>
            {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
            <div className="mt-3 max-h-48 overflow-y-auto rounded-md border border-slate-200 bg-white">
                {isLoading ? <p className="p-3 text-sm text-slate-500">Loading officers...</p> : officers.length === 0 ? <p className="p-3 text-sm text-slate-500">No active officers found.</p> : officers.map((officer) => (
                    <label key={officer.id} className="flex cursor-pointer items-center gap-3 border-b border-slate-100 px-3 py-2.5 last:border-0 hover:bg-slate-50">
                        <input type="checkbox" disabled={disabled} checked={selectedIds.includes(officer.id)} onChange={() => toggle(officer.id)} />
                        <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-slate-800">{officer.fullName}</span>
                            <span className="block truncate text-xs text-slate-500">{officer.employeeId} · {officer.email}</span>
                        </span>
                    </label>
                ))}
            </div>
            {selectedIds.length > 0 && <button type="button" disabled={disabled} onClick={() => onChange([])} className="mt-2 text-xs font-semibold text-blue-800 hover:underline disabled:opacity-50">Remove all assignments</button>}
        </section>
    );
};
