import { MapPin, Trash2, X } from "lucide-react";
import type { EventLocation } from "../../../services/events";

type EventLocationsCardProps = {
    locations: EventLocation[];
    isLoading: boolean;
    error: string;
    onDelete: (location: EventLocation) => void;
    onClose: () => void;
};

export const EventLocationsCard = ({ locations, isLoading, error, onDelete, onClose }: EventLocationsCardProps) => (
    <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 p-4" onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
    }}>
        <section role="dialog" aria-modal="true" aria-labelledby="event-locations-title" className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl sm:p-7">
            <div className="flex items-start justify-between gap-4">
                <div>
                    <h2 id="event-locations-title" className="text-xl font-bold text-blue-900">Manage event locations</h2>
                    <p className="mt-1 text-sm text-slate-600">Manage the locations where your events will take place. Default locations stay available. Removing a custom location hides it from the choice of new events.</p>
                </div>
                {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
                <button aria-label="Close locations" onClick={onClose} className="rounded-md p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button>
            </div>
            {isLoading ? <p className="py-8 text-center text-sm text-slate-500">Loading locations...</p> : (
                <ul className="mt-5 divide-y divide-slate-100">
                    {locations.map((location) => (
                        <li key={location.id ?? location.name} className="flex items-center justify-between gap-4 py-3">
                            <span className="flex items-center gap-2 text-sm font-medium text-slate-800">
                                <MapPin size={16} className="text-slate-400" />
                                {location.name}
                                {location.isDefault && <span className="text-xs font-normal text-slate-500">Default</span>}
                            </span>
                            {!location.isDefault && (
                                <button onClick={() => onDelete(location)} className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50">
                                    <Trash2 size={14} /> Delete
                                </button>
                            )}
                        </li>
                    ))}
                    {locations.length === 0 && <li className="py-6 text-center text-sm text-slate-500">No event locations are available.</li>}
                </ul>
            )}
            <div className="mt-5 flex justify-end">
                <button onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Close</button>
            </div>
        </section>
    </div>
);
