import { Archive, ArchiveRestore } from "lucide-react";

type StudentBulkActionCardProps = {
    action: "archive" | "restore";
    count: number;
    isSubmitting: boolean;
    error: string;
    onConfirm: () => void;
    onClose: () => void;
};

export const StudentBulkActionCard = ({ action, count, isSubmitting, error, onConfirm, onClose }: StudentBulkActionCardProps) => {
    const isArchive = action === "archive";
    const title = isArchive ? "Archive selected students" : "Restore selected students";

    return (
        <div className="fixed inset-0 z-70 flex items-center justify-center bg-black/50 p-4" onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isSubmitting) onClose();
        }}>
            <section role="dialog" aria-modal="true" aria-labelledby="student-bulk-action-title" className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl">
                <h2 id="student-bulk-action-title" className={`flex items-center gap-2 text-base font-bold ${isArchive ? "text-red-800" : "text-emerald-800"}`}>
                    {isArchive ? <Archive size={19} /> : <ArchiveRestore size={19} />} {title}
                </h2>
                <p className="mt-3 text-sm text-slate-700">
                    {isArchive ? "Archive" : "Restore"} {count} selected student{count === 1 ? "" : "s"}?
                </p>
                {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
                <div className="mt-5 flex justify-between gap-3">
                    <button type="button" onClick={onClose} disabled={isSubmitting} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
                    <button type="button" onClick={onConfirm} disabled={isSubmitting} className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${isArchive ? "bg-red-700 hover:bg-red-800" : "bg-emerald-700 hover:bg-emerald-800"}`}>
                        {isSubmitting ? (isArchive ? "Archiving..." : "Restoring...") : "Confirm"}
                    </button>
                </div>
            </section>
        </div>
    );
};
