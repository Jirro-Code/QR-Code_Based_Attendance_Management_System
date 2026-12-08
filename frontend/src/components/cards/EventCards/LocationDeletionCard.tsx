import { TriangleAlert } from "lucide-react";
import type { EventLocation } from "../../../services/events";

type LocationDeletionCardProps = {
    location: EventLocation;
    isSubmitting: boolean;
    error: string;
    onConfirm: () => void;
    onClose: () => void;
};

export const LocationDeletionCard = ({ location, isSubmitting, error, onConfirm, onClose }: LocationDeletionCardProps) => (
    <div className="fixed inset-0 z-70 flex items-center justify-center bg-black/50 p-4" onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose();
    }}>
        <section role="dialog" aria-modal="true" aria-labelledby="delete-location-title" className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl">
            <h2 id="delete-location-title" className="flex items-center gap-2 text-base font-bold text-red-800">
                <TriangleAlert size={20} /> Remove custom location
            </h2>
            <p className="mt-3 text-sm text-slate-700">
                Remove <strong>{location.name}</strong> from the available locations? Existing events at this location will remain unchanged.
            </p>
            {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
            <div className="mt-5 flex justify-between gap-3">
                <button type="button" onClick={onClose} disabled={isSubmitting} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
                <button type="button" onClick={onConfirm} disabled={isSubmitting} className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50">
                    {isSubmitting ? "Removing..." : "Remove location"}
                </button>
            </div>
        </section>
    </div>
);
