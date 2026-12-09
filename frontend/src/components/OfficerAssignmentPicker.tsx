import { useMemo, useState } from "react";
import { useOfficerCandidates } from "../hooks/useOfficerCandidates";
import type { AttendanceOfficer } from "../services/officers";

type OfficerAssignmentPickerProps = {
    selectedIds: string[];
    onChange: (ids: string[]) => void;
    disabled?: boolean;
    eventId?: string;
    eventDate: string;
    eventStartTime: string;
    eventEndTime: string;
    selectedOfficers?: Pick<AttendanceOfficer, "id" | "fullName" | "employeeId">[];
};

export const OfficerAssignmentPicker = ({ selectedIds, onChange, disabled = false, eventId, eventDate, eventStartTime, eventEndTime, selectedOfficers = [] }: OfficerAssignmentPickerProps) => {
    const [search, setSearch] = useState("");
    const [refreshKey, setRefreshKey] = useState(0);
    const schedule = useMemo(
        () => eventDate && eventStartTime && eventEndTime ? { eventId, eventDate, eventStartTime, eventEndTime } : undefined,
        [eventDate, eventEndTime, eventId, eventStartTime],
    );
    const { officers, isLoading, error } = useOfficerCandidates(search, schedule, refreshKey);

    const toggle = (id: string) => {
        onChange(selectedIds.includes(id)
            ? selectedIds.filter((selectedId) => selectedId !== id)
            : [...selectedIds, id]);
        setRefreshKey((current) => current + 1);
    };

    return (
        <section className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h3 className="text-sm font-semibold text-slate-900">Attendance officers</h3>
                    <p className="text-xs text-slate-500">Only officers without overlapping event assignments are available.</p>
                </div>
                <p className="text-xs font-medium text-slate-600">{selectedIds.length} selected</p>
            </div>
            <label className="mt-3 block text-xs font-medium text-slate-600">
                Search active officers
                <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} disabled={disabled} placeholder="Full name or Employee ID" className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-normal" />
            </label>
            {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
            {!schedule && <p className="mt-2 text-xs text-slate-600">Choose a date, start time, and end time to see available officers.</p>}
            {selectedIds.length > 0 && <div className="mt-3 flex flex-wrap gap-2">
                {selectedIds.map((id) => {
                    const selected = selectedOfficers.find((officer) => officer.id === id) ?? officers.find((officer) => officer.id === id);
                    return <span key={id} className="inline-flex items-center gap-2 rounded-full bg-blue-100 px-3 py-1 text-xs font-medium text-blue-900">
                        {selected ? `${selected.fullName} · ${selected.employeeId}` : `Selected officer · ${id.slice(0, 8)}`}
                        <button type="button" disabled={disabled} onClick={() => toggle(id)} aria-label={`Remove selected officer ${id}`} className="font-bold disabled:opacity-50">×</button>
                    </span>;
                })}
            </div>}
            <div className="mt-3 max-h-48 overflow-y-auto rounded-md border border-slate-200 bg-white">
                {!schedule ? <p className="p-3 text-sm text-slate-500">Set the event schedule before assigning officers.</p> : isLoading ? <p className="p-3 text-sm text-slate-500">Loading officers...</p> : officers.filter(({ id }) => !selectedIds.includes(id)).length === 0 ? <p className="p-3 text-sm text-slate-500">No available officers found.</p> : officers.filter(({ id }) => !selectedIds.includes(id)).map((officer) => (
                    <label key={officer.id} className="flex cursor-pointer items-center gap-3 border-b border-slate-100 px-3 py-2.5 last:border-0 hover:bg-slate-50">
                        <input type="checkbox" disabled={disabled} checked={false} onChange={() => toggle(officer.id)} />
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
