import { useState } from "react";
import { ApiError } from "../../services/error";
import { archiveAttendancesBulk, updateAttendancesBulk } from "../../services/attendance";

type AttendanceBulkActionCardProps = {
    action: "archive" | "edit";
    ids: string[];
    onClose: () => void;
    onComplete: (action: "archive" | "edit", isLate?: boolean) => void;
};

export const AttendanceBulkActionCard = ({ action, ids, onClose, onComplete }: AttendanceBulkActionCardProps) => {
    const [isLate, setIsLate] = useState<boolean | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const submit = async () => {
        if (busy || (action === "edit" && isLate === null)) return;
        setBusy(true);
        setError("");
        try {
            if (action === "archive") await archiveAttendancesBulk(ids);
            else await updateAttendancesBulk(ids, isLate!);
            onComplete(action, isLate ?? undefined);
        } catch (cause) {
            setError(cause instanceof ApiError ? cause.message : "Unable to update the selected attendance records.");
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="fixed inset-0 z-120 flex items-center justify-center bg-black/40 p-4" role="presentation" onClick={onClose}>
            <section role="dialog" aria-modal="true" aria-labelledby="attendance-bulk-title" onClick={(event) => event.stopPropagation()} className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
                <h2 id="attendance-bulk-title" className="text-lg font-bold text-slate-950">{action === "archive" ? "Archive attendance records?" : "Edit selected attendance records"}</h2>
                <p className="mt-2 text-sm text-slate-600">{action === "archive"
                    ? `${ids.length} selected active records will be archived. This preserves their attendance history.`
                    : `Only the attendance status of these ${ids.length} selected records will change.`}</p>
                {action === "edit" && (
                    <fieldset className="mt-4">
                        <legend className="text-sm font-semibold text-slate-800">Set status for selected records</legend>
                        <div className="mt-2 flex gap-4">
                            <label className="flex items-center gap-2 text-sm text-slate-700"><input type="radio" name="bulk-attendance-status" checked={isLate === false} onChange={() => setIsLate(false)} /> On Time</label>
                            <label className="flex items-center gap-2 text-sm text-slate-700"><input type="radio" name="bulk-attendance-status" checked={isLate === true} onChange={() => setIsLate(true)} /> Late</label>
                        </div>
                    </fieldset>
                )}
                {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
                <div className="mt-6 flex justify-end gap-2">
                    <button type="button" disabled={busy} onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">Cancel</button>
                    <button type="button" disabled={busy || (action === "edit" && isLate === null)} onClick={() => void submit()} className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${action === "archive" ? "bg-red-700 hover:bg-red-800" : "bg-blue-900 hover:bg-blue-800"}`}>
                        {busy ? "Applying..." : action === "archive" ? "Confirm archive" : "Apply status"}
                    </button>
                </div>
            </section>
        </div>
    );
};
