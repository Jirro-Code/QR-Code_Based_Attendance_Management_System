import { type Event } from "../../../services/events.ts";
import { getAttendanceByEventId, type Attendance } from "../../../services/attendance.ts";
import { AttendanceListCell } from "../../ListCells/AttendanceListCell.tsx";
import { NotificationCard } from "./../NotificationCard.tsx";
import { useEffect, useMemo, useState } from "react";
import { useScrollFunctions } from "../../../hooks/useScrollFunctions.ts";
import { CancelButton } from "../../Button.tsx";
import { AttendanceBulkActionCard } from "../AttendanceBulkActionCard.tsx";
import { Copy, FileDown } from "lucide-react";
import { useAttendanceExport } from "../../../hooks/useAttendanceExport.ts";
import { matchesAttendanceFilters } from "../../../utils/attendanceFilters.ts";
import { ApiError } from "../../../services/error.ts";

type AttendanceCardProps = {
    event: Partial<Event> & Pick<Event, "id" | "eventName" | "eventDate">;
    selectedStrands?: string[];
    selectedSections?: string[];
    strand?: string | null;
    section?: string | null;
    isOnArchive: boolean;
    onComplete: () => void;
    onClose: () => void;
};

export const AttendanceCard = ({ event, selectedStrands = [], selectedSections = [], strand, section, isOnArchive, onClose, onComplete }: AttendanceCardProps) => {
    const strands = useMemo(() => selectedStrands.length ? selectedStrands : strand ? [strand] : [], [selectedStrands, strand]);
    const sections = useMemo(() => selectedSections.length ? selectedSections : section && strand ? [`${strand}|${section}`] : [], [selectedSections, section, strand]);
    const { useDisableScroll } = useScrollFunctions();
    useDisableScroll();
    const [attendanceArray, setAttendanceArray] = useState<Attendance[]>([]);
    const [loadError, setLoadError] = useState<{ eventId: string; message: string } | null>(null);
    const [showNotification, setShowNotification] = useState<boolean>(false);
    const [notificationMessage, setNotificationMessage] = useState<{ title: string; message: string }>({
        title: "",
        message: ""
    });
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [bulkAction, setBulkAction] = useState<"archive" | "edit" | null>(null);
    const [showExportMenu, setShowExportMenu] = useState(false);
    const attendanceExport = useAttendanceExport();
    const error = loadError?.eventId === event.id ? loadError.message : "";
    
    const formatDate = (dateString: string) => {
        return new Date(dateString).toLocaleDateString("en-US", {
            year: "numeric",
            month: "long",
            day: "numeric",
        });
    };
    
    const sortByAttendedAt = (data: Attendance[]) =>
        [...data].sort((a, b) => new Date(a.attendedAt).getTime() - new Date(b.attendedAt).getTime());
    
    useEffect(() => {
        let current = true;
        getAttendanceByEventId(event.id)
            .then(({ attendance: records }: { attendance: Attendance[] }) => {
                if (current) setAttendanceArray(sortByAttendedAt(records));
            })
            .catch((cause: unknown) => {
                if (!current) return;
                setAttendanceArray([]);
                if (cause instanceof ApiError && cause.status === 404) return;
                setLoadError({
                    eventId: event.id,
                    message: cause instanceof Error ? cause.message : "Unable to load attendance records.",
                });
            });
        return () => { current = false; };
    }, [event.id]);
    
    const onUpdatedAttendance = (updated: Attendance) => {
        setAttendanceArray((prev) =>
            prev.map((a) => a.id === updated.id ? updated : a)
        );
    }
    
    const onArchivedAttendance = (deletedId: string) => {
        onComplete();
        setAttendanceArray((prev) => prev.filter((a) => a.id !== deletedId));
        setSelectedIds((prev) => prev.filter((id) => id !== deletedId));
    };
    
    const isArchivedRecord = (attendance: Attendance) =>
    attendance.isArchived === true ||
    attendance.isArchivedByStudent === true ||
    attendance.isArchivedByEvent === true;
    
    const visibleRecords = useMemo(() => attendanceArray.filter((record) =>
        (isOnArchive ? isArchivedRecord(record) : !isArchivedRecord(record))
        && matchesAttendanceFilters(record, strands, sections)), [attendanceArray, isOnArchive, sections, strands]);
    const eligibleRecords = visibleRecords.filter((record) => !isArchivedRecord(record));
    const toggleSelection = (id: string) => setSelectedIds((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
    const exportEvent = {
        eventName: event.eventName,
        eventLocation: event.eventLocation,
        eventDate: event.eventDate,
        eventStartTime: event.eventStartTime,
        eventEndTime: event.eventEndTime,
    };
    const applyBulkAction = (action: "archive" | "edit", isLate?: boolean) => {
        if (action === "archive") {
            const ids = new Set(selectedIds);
            setAttendanceArray((current) => current.filter((record) => !ids.has(record.id)));
            setNotificationMessage({ title: "Attendance archived", message: `${ids.size} attendance record(s) were archived.` });
        } else if (isLate !== undefined) {
            setAttendanceArray((current) => current.map((record) => selectedIds.includes(record.id) ? { ...record, isLate } : record));
            setNotificationMessage({ title: "Attendance updated", message: `${selectedIds.length} attendance record(s) were updated.` });
        }
        onComplete();
        setSelectedIds([]);
        setBulkAction(null);
        setShowNotification(true);
    };
    
    const color = isOnArchive ? "gray-500" : "blue-900";
    return (
        <div onClick={onClose} className="fixed inset-0 flex items-center justify-center bg-black/40 p-3 z-10 backdrop-blur-[2px]">
            <div onClick={(e) => e.stopPropagation()} className="z-100 bg-white w-full max-w-4xl rounded-md overflow-hidden shadow-xl relative">
                
                <div className={`bg-${color} px-5 py-4 flex flex-col gap-1.5 relative`}>
                    <button className="absolute top-3 right-3">
                        <CancelButton onClose={onClose} color="white" />
                    </button>
                    
                    <h1 className="w-4/5 text-white text-lg font-bold overflow-hidden text-ellipsis whitespace-nowrap">
                        {event.eventName}
                    </h1>
                    
                    <div className="w-full flex justify-between items-center">
                        <h4 className="text-white/90 text-sm">{visibleRecords.length} Attendees</h4>
                        {strands.length ? (<h4 className="text-white/90 text-sm">{strands.join(", ")}</h4>) : <p></p>}
                        {sections.length ? (<h4 className="text-white/90 text-sm">{sections.length} section(s)</h4>) : <p></p>}
                        <h4 className="text-white/90 text-sm">{formatDate(event.eventDate)}</h4>
                    </div>
                    {error && (<p className="text-red-700 px-2 py-1 text-sm w-fit mt-1">{error}</p>)}
                </div>
                {!isOnArchive && <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-5 py-3">
                    <div className="relative">
                        <button type="button" disabled={visibleRecords.length === 0 || attendanceExport.action !== null} onClick={() => setShowExportMenu((open) => !open)} className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-50">
                            <FileDown size={14} /> Export / Copy
                        </button>
                        {showExportMenu && <div role="menu" className="absolute left-0 top-full z-20 mt-1 min-w-44 rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
                            <button role="menuitem" type="button" disabled={attendanceExport.action !== null} onClick={() => { setShowExportMenu(false); void attendanceExport.exportPdf(exportEvent, visibleRecords); }} className="block w-full rounded-md px-3 py-2 text-left text-sm hover:bg-slate-50 disabled:opacity-50">Download PDF</button>
                            <button role="menuitem" type="button" disabled={attendanceExport.action !== null} onClick={() => { setShowExportMenu(false); void attendanceExport.exportExcel(exportEvent, visibleRecords); }} className="block w-full rounded-md px-3 py-2 text-left text-sm hover:bg-slate-50 disabled:opacity-50">Download Excel</button>
                            <button role="menuitem" type="button" disabled={attendanceExport.action !== null} onClick={() => { setShowExportMenu(false); void attendanceExport.copyRecords(exportEvent, visibleRecords); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-slate-50 disabled:opacity-50"><Copy size={14} /> Copy for spreadsheet</button>
                        </div>}
                    </div>
                    {attendanceExport.action && <span role="status" className="text-xs text-slate-500">{attendanceExport.action === "copy" ? "Copying..." : "Preparing export..."}</span>}
                    {attendanceExport.error && <span role="alert" className="text-xs text-red-700">{attendanceExport.error}</span>}
                    {attendanceExport.message && <span role="status" className="text-xs text-emerald-700">{attendanceExport.message}</span>}
                    <button type="button" onClick={() => setSelectedIds(eligibleRecords.map((record) => record.id))} disabled={eligibleRecords.length === 0} className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-50">Select all eligible</button>
                    <span className="text-xs text-slate-600">{selectedIds.length} selected</span>
                    {selectedIds.length > 0 && <>
                        <button type="button" onClick={() => setSelectedIds([])} className="text-xs font-semibold text-slate-600 underline">Cancel selection</button>
                        <button type="button" onClick={() => setBulkAction("edit")} className="rounded-md border border-blue-200 px-3 py-1.5 text-xs font-semibold text-blue-800">Edit selected</button>
                        <button type="button" onClick={() => setBulkAction("archive")} className="rounded-md border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700">Archive selected</button>
                    </>}
                </div>}
                <div className="scrollable-card bg-gray-50 h-100 overflow-y-auto overflow-x-auto overscroll-contain">
                    
                    <div className="min-w-180 grid grid-cols-[auto_0.3fr_repeat(7,1fr)] border-b border-gray-200 bg-white sticky top-0 px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide shadow-sm">
                        <div></div>
                        <div>#</div>
                        <div>Name</div>
                        <div>Strand</div>
                        <div>Section</div>
                        <div>Student ID</div>
                        <div>Status</div>
                        <div>Time</div>
                        <div className="flex justify-end">Actions</div>
                    </div>
                    
                    <div className="min-w-160 grid grid-cols-1 divide-y divide-gray-100">
                        {
                            visibleRecords.length > 0 ? (
                                visibleRecords.map((attendance: Attendance, index: number) => (
                                        <AttendanceListCell key={attendance.id} attendance={attendance} number={index + 1}
                                            isSelected={selectedIds.includes(attendance.id)} onSelectionChange={() => toggleSelection(attendance.id)}
                                            onUpdated={(attendance) => onUpdatedAttendance(attendance)}
                                            onRestored={isOnArchive ? (attendanceId) => onArchivedAttendance(attendanceId) : undefined}
                                            onArchived={!isOnArchive ? (attendanceId) => onArchivedAttendance(attendanceId) : undefined}
                                            setShowNotification={setShowNotification}
                                            onSetNotif={setNotificationMessage}
                                        />
                                ))
                            ) : (
                                <p className="text-center text-gray-400 text-sm py-10">No records found.</p>
                            )
                        }
                    </div>
                    
                </div>
            </div>
            
            {showNotification && (<NotificationCard title={notificationMessage.title} message={notificationMessage.message} onClose={() => setShowNotification(false)}/>)}
            {bulkAction && <AttendanceBulkActionCard action={bulkAction} ids={selectedIds} onClose={() => setBulkAction(null)} onComplete={applyBulkAction} />}
        </div>
    );
}