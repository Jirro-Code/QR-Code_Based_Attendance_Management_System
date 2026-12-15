import { AlertTriangle, TriangleAlert } from "lucide-react";

type OfficerBulkActionCardProps = {
    count: number;
    archived: boolean;
    busy: boolean;
    error: string;
    username?: string;
    onClose: () => void;
    onConfirm: () => void;
};

export const OfficerBulkActionCard = ({ count, archived, busy, error, username, onClose, onConfirm }: OfficerBulkActionCardProps) => {
    
    if (count === 1 && !archived) {
        return (
            <div onClick={onClose} className="fixed inset-0 bg-black/40 flex items-center justify-center z-60 p-4">
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="officer-action-title"
                    onClick={(e) => e.stopPropagation()}
                    className="bg-white rounded-lg shadow-lg p-5 flex flex-col gap-3 max-w-xs w-full"
                >
                    <h1 id="officer-action-title" className="text-red-800 text-base font-bold flex gap-1">
                        <TriangleAlert /> Archive Officer
                    </h1>

                    <p role="alert" className="text-red-600 text-sm">{error}</p>

                    <p className="text-gray-700 text-sm overflow-hidden truncate">
                        Are you sure you want to archive <br />
                        <b className="truncate">{username ?? "this officer"}</b>?
                    </p>

                    <div className="flex justify-between items-center mt-1">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={busy}
                            className="bg-gray-100 border border-gray-400 hover:bg-gray-200 text-gray-500 font-bold py-1.5 px-4 rounded disabled:opacity-50"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={onConfirm}
                            disabled={busy}
                            className="bg-red-700 hover:bg-red-800 w-32 text-white font-bold py-1.5 px-4 rounded disabled:opacity-50"
                        >
                            {busy ? "Archiving..." : "Yes, Archive"}
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    
    return (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 p-4">
            <section role="dialog" aria-modal="true" aria-labelledby="officer-action-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
                <div className="flex items-start gap-3">
                    <span className={`rounded-full p-2 ${archived ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>
                        <AlertTriangle size={20} />
                    </span>
                    <div>
                        <h2 id="officer-action-title" className="text-lg font-bold text-slate-950">
                            {archived ? "Restore attendance officers?" : "Archive attendance officers?"}
                        </h2>
                        <p className="mt-2 text-sm leading-6 text-slate-600">
                            {archived
                                ? `Restore ${count} selected account${count === 1 ? "" : "s"}? Restoring accounts does not restore their removed event assignments.`
                                : `Archive ${count} selected account${count === 1 ? "" : "s"}? They will lose access immediately, and their active event assignments will be removed.`}
                        </p>
                    </div>
                    {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
                </div>
                <div className="mt-6 flex justify-end gap-3">
                    <button type="button" disabled={busy} onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
                    <button type="button" disabled={busy} onClick={onConfirm} className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${archived ? "bg-emerald-700 hover:bg-emerald-800" : "bg-red-700 hover:bg-red-800"}`}>
                        {busy ? "Working..." : archived ? "Restore" : "Archive"}
                    </button>
                </div>
            </section>
        </div>
    );
};