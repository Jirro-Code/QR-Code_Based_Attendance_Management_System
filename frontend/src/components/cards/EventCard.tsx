import { type Event } from "../../services/events";
import { Calendar, Clock3, Eye, Archive, ArchiveRestore } from "lucide-react";
import { formatPhtTime } from "../../utils/eventSchedule";

type EventListCellProps = {
    event: Partial<Event>;
    onLoadView: () => void;
    isOnArchivedPage: boolean;
    isAdmin: boolean;
    onArchive?: () => void;
    onRestore?: () => void;
};

export const EventCard = ({ event, onArchive, onRestore, onLoadView, isOnArchivedPage, isAdmin }: EventListCellProps) => {
    const formatDate = (dateString: string) => {
        const [year, month, day] = dateString.split("-").map(Number);
        return new Date(year, month - 1, day).toLocaleDateString("en-US", {
            year: "numeric",
            month: "long",
            day: "numeric",
        });
    };
    
    const color = event.isArchived ? "bg-gray-500 hover:bg-gray-600" : "bg-blue-800 hover:bg-blue-900";
    
    return (
        <div className="group w-full flex flex-col border border-gray-200 rounded-xl p-5 shadow-sm hover:shadow-md transition-shadow bg-white">
            <h3 className="font-semibold text-gray-900 truncate" title={event.eventName}>
                {event.eventName}
            </h3>
            
            <div className="flex items-center gap-1.5 mt-1.5 text-sm text-gray-500">
                <Calendar className="w-4 h-4 shrink-0" />
                <span>{formatDate(event.eventDate!)}</span>
            </div>
            {event.eventStartTime && (
                <div className="mt-1 flex items-center gap-1.5 text-sm text-gray-500">
                    <Clock3 className="h-4 w-4 shrink-0" />
                    <span>{formatPhtTime(event.eventStartTime)}{event.eventEndTime ? `–${formatPhtTime(event.eventEndTime)} PHT` : ""}</span>
                </div>
            )}
            
            <div className="flex gap-2 mt-5">
                <button onClick={onLoadView} className={`flex-1 flex items-center justify-center gap-1.5  ${!isAdmin && "mt-2"}  ${color} text-white text-sm font-semibold py-2 px-3 rounded-lg transition-colors`}>
                    <Eye className="w-4 h-4" />
                    View
                </button>
                {isAdmin && (isOnArchivedPage ? 
                    <button onClick={onRestore} className="flex items-center justify-center hover:bg-green-50 text-green-800 py-2 px-3 rounded-lg transition-colors" >
                        <ArchiveRestore className="w-4 h-4" />
                    </button>
                    : 
                    (
                        <button onClick={onArchive} className="flex items-center justify-center hover:bg-red-50 text-red-700 py-2 px-3 rounded-lg transition-colors">
                            <Archive className="w-4 h-4" />
                        </button>
                    ))
                }
            </div>
        </div>
    );
}