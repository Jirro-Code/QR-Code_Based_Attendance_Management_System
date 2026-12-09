import { useState } from "react";

type ApplicationBulkActionCardProps = {
    action: "approve" | "reject";
    count: number;
    isSubmitting: boolean;
    error: string;
    onConfirm: (reason?: string) => Promise<boolean>;
    onClose: () => void;
};

export const ApplicationBulkActionCard = ({ action, count, isSubmitting, error, onConfirm, onClose }: ApplicationBulkActionCardProps) => {
    const [reason, setReason] = useState("");

    return (
        <div className="fixed inset-0 z-120 flex items-center justify-center bg-black/40 p-4" role="presentation" onClick={isSubmitting ? undefined : onClose}>
            <section role="dialog" aria-modal="true" aria-labelledby="application-bulk-title" onClick={(event) => event.stopPropagation()} className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
                <h2 id="application-bulk-title" className="text-lg font-bold text-slate-950">{action === "approve" ? "Approve selected applications?" : "Reject selected applications?"}</h2>
                <p className="mt-2 text-sm text-slate-600">{count} selected application(s) will be processed individually using the existing account workflow.</p>
                {action === "reject" && <label className="mt-4 block text-sm font-medium text-slate-800">
                    Rejection reason (included in each email)
                    <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={2000} rows={4} required className="mt-1 w-full resize-y rounded-md border border-slate-300 px-3 py-2 text-sm" />
                </label>}
                {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
                <div className="mt-6 flex justify-end gap-2">
                    <button type="button" disabled={isSubmitting} onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700">Cancel</button>
                    <button type="button" disabled={isSubmitting || (action === "reject" && !reason.trim())} onClick={() => void onConfirm(action === "reject" ? reason : undefined)} className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${action === "reject" ? "bg-red-700 hover:bg-red-800" : "bg-emerald-700 hover:bg-emerald-800"}`}>
                        {isSubmitting ? "Processing..." : `Confirm ${action}`}
                    </button>
                </div>
            </section>
        </div>
    );
};
