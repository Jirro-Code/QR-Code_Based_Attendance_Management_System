import { RotateCcw } from "lucide-react";

type UnarchiveEventsCardProps = {
    count: number;
    isSubmitting: boolean;
    error: string;
    onConfirm: () => void;
    onClose: () => void;
};

export const UnarchiveEventsCard = ({ count, isSubmitting, error, onConfirm, onClose }: UnarchiveEventsCardProps) => (
    <div className="fixed inset-0 z-70 flex items-center justify-center bg-black/50 p-4" onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose();
    }}>
        <section role="dialog" aria-modal="true" aria-labelledby="restore-events-title" className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl">
            <h2 id="restore-events-title" className="flex items-center gap-2 text-base font-bold text-emerald-800">
                <RotateCcw size={20} /> Restore selected events
            </h2>
            <p className="mt-3 text-sm text-slate-700">
                Restore {count} selected event{count === 1 ? "" : "s"}?
            </p>
            {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
            <div className="mt-5 flex justify-between gap-3">
                <button type="button" onClick={onClose} disabled={isSubmitting} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
                <button type="button" onClick={onConfirm} disabled={isSubmitting} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">
                    {isSubmitting ? "Restoring..." : "Confirm restore"}
                </button>
            </div>
        </section>
    </div>
);
