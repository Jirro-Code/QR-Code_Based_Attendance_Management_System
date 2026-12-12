import { getEventById, type Event, type EventSpecification } from "../../../services/events";
import { CancelButton } from "../../Button";
import { Clock3, SquarePen } from "lucide-react";
import { useEffect, useState } from "react";
import { getEventOfficerAssignments } from "../../../services/officers";
import { formatPhtTime, getEventStatus } from "../../../utils/eventSchedule";
import { useEventStatusClock } from "../../../hooks/useEventStatusClock";
import { institutionSpecification } from "../StrandSelectionCard";

type ViewEventCardProps = {
    event: Partial<Event>;
    onClose: () => void;
    onUpdate?: () => void;
};

export const ViewEventCard = ({ event, onClose, onUpdate }: ViewEventCardProps) => {

    const [assignedOfficers, setAssignedOfficers] = useState<string[]>([]);
    const [assignmentError, setAssignmentError] = useState("");
    const [specification, setSpecification] = useState<EventSpecification | null>(null);
    const [specificationError, setSpecificationError] = useState("");
    const now = useEventStatusClock();

    useEffect(() => {
        if (!event.id) return;
        let current = true;
        getEventById(event.id)
            .then((data: { event: Event }) => {
                if (current) setSpecification(data.event.specification ?? institutionSpecification);
            })
            .catch((cause: unknown) => {
                if (current) setSpecificationError(cause instanceof Error ? cause.message : "Unable to load event strands.");
            });
        return () => { current = false; };
    }, [event.id, onUpdate]);

    useEffect(() => {
        if (!event.id || !onUpdate) return;
        let current = true;
        getEventOfficerAssignments(event.id)
            .then(({ assignments }) => {
                if (current) setAssignedOfficers(assignments.map(({ username, employeeId }) => `${username} (${employeeId})`));
            })
            .catch((cause: unknown) => {
                if (current) setAssignmentError(cause instanceof Error ? cause.message : "Unable to load assigned officers.");
            });
        return () => { current = false; };
    }, [event.id, onUpdate]);

    const allowedStrands = !specification
        ? []
        : specification.institution
            ? ["Institution"]
            : Object.entries(specification)
                .filter(([key, value]) => key !== "institution" && value === true)
                .map(([key]) => key.toUpperCase());
    
    const formatDate = (dateString: string) => {
        const [year, month, day] = dateString.split("-").map(Number);
        return new Date(year, month - 1, day).toLocaleDateString("en-US", {
            year: "numeric",
            month: "long",
            day: "numeric",
        });
    };
    
    const formatDateTime = (dateString: string) => {
        return new Date(dateString).toLocaleString("en-PH", {
            timeZone: "Asia/Manila",
            year: "numeric",
            month: "long",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
        });
    }
    
    const color = event.isArchived ? "gray-500" : "blue-900";
    return (
        <div onClick={onClose} className="fixed inset-0 bg-black/40 flex items-center flex-col justify-center z-30 p-3">
            <div onClick={(e) => e.stopPropagation()} className={`flex max-w-md sm:max-w-3xl w-full rounded-t-lg px-9 py-5 justify-between items-center bg-${color}`}>
                <p className="font-bold text-2xl text-white flex-1 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">{event.eventName}</p>
                <CancelButton onClose={onClose} color="white" />
            </div>
            <div onClick={(e) => e.stopPropagation()} className="bg-white pt-6 pb-7 px-5 sm:px-9 rounded-b-lg shadow-md flex flex-col sm:max-w-3xl max-w-md w-full max-h-[calc(100dvh-7rem)] overflow-y-auto overscroll-contain">
                <div className="flex flex-col sm:flex-row sm:gap-10 gap-3 w-full">
                    <div className="flex flex-col w-full">
                        <div>
                            <p className="text-gray-700 font-bold mb-1">Description</p>
                            <p className={`scrollable-card bg-gray-100 border border-gray-300 rounded-md p-3 w-full ${onUpdate ? "h-30" : "h-40"} overflow-y-auto overscroll-contain whitespace-pre-wrap wrap-break-word text-sm text-gray-600 leading-relaxed`}>
                                {event.eventDescription}
                            </p>
                        </div>
                        <div className="w-full flex flex-col divide-y divide-gray-100 border-y border-gray-100">
                            <div className="flex justify-between py-2.5 text-sm">
                                <span className="font-medium text-gray-900">Date:</span>
                                <span className="text-gray-700">{formatDate(event.eventDate!)}</span>
                            </div>
                            <div className="flex justify-between py-2.5 text-sm">
                                <span className="flex items-center gap-1 font-medium text-gray-900"><Clock3 size={15} /> Event time (PHT):</span>
                                <span className="text-gray-700">
                                    {formatPhtTime(event.eventStartTime)}
                                    {event.eventEndTime ? `–${formatPhtTime(event.eventEndTime)}` : ""}
                                </span>
                            </div>
                            <div className="flex justify-between py-2.5 text-sm"><span className="font-medium text-gray-900">Status:</span><span className="text-gray-700">{event.endedAt ? "Completed early" : getEventStatus(event, now)}</span></div>
                            <div className="flex justify-between py-2.5 text-sm"><span className="font-medium text-gray-900">Late Time:</span><span className="text-gray-700">{formatPhtTime(event.lateTime ?? event.eventStartTime)}</span></div>
                            {event.endedAt && <div className="flex justify-between py-2.5 text-sm"><span className="font-medium text-gray-900">Ended early at:</span><span className="text-gray-700">{formatDateTime(event.endedAt)}</span></div>}
                            <div className="flex justify-between py-2.5 text-sm">
                                <span className="font-medium text-gray-900">Location:</span>
                                <span className="text-gray-700">{event.eventLocation}</span>
                            </div>
                        </div>
                    </div>
                    <div className="flex flex-col gap-3 w-full">
                        <div>
                            <p className="text-gray-700 font-bold mb-1">Allowed strands</p>
                            <div className="bg-gray-100 border border-gray-300 rounded-md p-3 w-full h-auto overflow-y-auto overscroll-contain whitespace-pre-wrap wrap-break-word text-sm text-gray-600 leading-relaxed">
                                {specificationError
                                    ? <p role="alert" className="text-red-700">{specificationError}</p>
                                    : specification
                                        ? <ul className="grid grid-flow-col grid-rows-4 justify-start gap-x-12 list-inside list-disc">{allowedStrands.map((strand) => <li key={strand}>{strand}</li>)}</ul>
                                        : "Loading..."}
                            </div>
                        </div>
                        {onUpdate && (
                            <div className="border-b border-gray-100 pb-3">
                                <p className="mb-1 font-medium text-gray-900">Assigned attendance officers</p>
                                {assignmentError
                                    ? <p role="alert" className="text-sm text-red-700">{assignmentError}</p>
                                    : assignedOfficers.length
                                        ? <ul className="list-inside list-disc text-sm text-gray-700">{assignedOfficers.map((officer) => <li key={officer}>{officer}</li>)}</ul>
                                        : <p className="text-sm text-gray-500">No officers assigned.</p>}
                            </div>
                        )}
                        
                        {onUpdate && (
                            <>
                                <div className="border-t border-gray-200 pt-2 mt-1 flex flex-col gap-1">
                                    <p className="text-gray-500 text-sm"><b>Created by:</b> {event.creator}</p>
                                    <p className="text-gray-500 text-sm"><b>Created at:</b> {formatDateTime(event.createdAt!)}</p>
                                    <p className="text-gray-500 text-sm"><b>Last updated at:</b> {formatDateTime(event.updatedAt!)}</p>
                                </div>
                            </>
                        )}
                    </div>
                </div>
                {onUpdate && (
                    <div className="flex justify-end items-center mt-2">
                        <button onClick={onUpdate} className="flex items-center justify-center gap-2 bg-none border border-blue-900 hover:bg-gray-100 text-blue-900 py-1 px-8 rounded transition-colors">
                            <SquarePen size={16} /> Edit
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
