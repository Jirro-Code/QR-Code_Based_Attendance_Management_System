import { type Attendance } from "../../services/attendance.ts";
import { type User } from "../../services/users.ts";
import { useView } from "../../hooks/useView.ts";
import { useEffect, useState } from "react";
import { Archive, ArchiveRestore, SquarePen } from "lucide-react";
import { UpdateAttendanceCard } from "../cards/UpdateCards/UpdateAttendanceCard.tsx";
import { ArchiveAttendanceCard } from "../cards/ArchiveCards/ArchiveAttendanceCard.tsx";
import { UnarchiveAttendanceCard } from "../cards/UnarchiveCards/UnarchiveAttendanceCard.tsx";

type ListCellProps = {
    attendance: Partial<Attendance>;
    number: number;
    onUpdated: (updatedAttendance: Attendance) => void;
    onArchived?: (attendanceId: string) => void;
    onRestored?: (attendanceId: string) => void;
    setShowNotification: React.Dispatch<React.SetStateAction<boolean>>;
    onSetNotif: React.Dispatch<React.SetStateAction<{ title: string; message: string }>>;
    isSelected?: boolean;
    onSelectionChange?: () => void;
};

export const AttendanceListCell = ({ attendance, number, onUpdated, onArchived, onRestored, setShowNotification, onSetNotif, isSelected = false, onSelectionChange }: ListCellProps) => {
    const [user, setUser] = useState<Partial<User>>(() => ({
        username: attendance.username,
        studentStrand: attendance.strand ?? undefined,
        studentSection: attendance.section ?? undefined,
        studentId: attendance.studentId ?? undefined,
    }));
    const [showUpdateCard, setShowUpdateCard] = useState<boolean>(false);
    const [showArchiveCard, setShowArchiveCard] = useState<boolean>(false);
    const [showUnarchiveCard, setShowUnarchiveCard] = useState<boolean>(false);
    const { useViewUser } = useView();
    
    useEffect(() => {
        if (attendance.userId && !attendance.username) {
            useViewUser(attendance.userId, () => {}).then((data) => {
                setUser(data);
            });
        }
    }, [attendance.userId, attendance.username]);
    
    return (
        <div className={`${number % 2 === 0 ? "bg-white" : "bg-gray-50"} min-w-180 grid grid-cols-[auto_0.3fr_repeat(7,1fr)] items-center px-5 py-3.5 text-sm hover:bg-blue-50/50 transition-colors`}>
            <div>{onSelectionChange && <input aria-label={`Select attendance record ${number}`} type="checkbox" checked={isSelected} onChange={onSelectionChange} className="h-4 w-4 accent-slate-900" />}</div>
            <div className="text-gray-400 font-medium">{number}</div>
            <div className="font-semibold text-gray-800 px-0.5 overflow-hidden text-ellipsis whitespace-nowrap">{user?.username}</div>
            <div className="text-gray-600 px-0.5">{user?.studentStrand}</div>
            <div className="text-gray-600 px-0.5">{user?.studentSection}</div>
            <div className="text-gray-600 px-0.5">{user?.studentId}</div>
            <div className="px-0.5">
                {attendance.isLate ? (
                    <p className="inline-flex items-center gap-1 text-red-800 text-xs font-semibold px-2.5 py-1">Late</p>
                ) : (
                    <p className="inline-flex items-center gap-1 text-green-800 text-xs font-semibold px-2.5 py-1">On Time</p>
                )}
            </div>
            <div className="text-gray-600 px-0.5">
                {new Date(attendance.attendedAt!).toLocaleTimeString("en-PH", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit", hour12: true })}
            </div>
            <div className="flex justify-end items-center gap-3">
                <button
                    onClick={() => setShowUpdateCard(true)}
                    className="p-1.5 rounded-md hover:bg-blue-100 transition-colors"
                    title="Edit attendance"
                >
                    <SquarePen className="w-4 h-4 text-blue-800" />
                </button>
                {onRestored ? (
                    <button
                        onClick={() => setShowUnarchiveCard(true)}
                        className="p-1.5 rounded-md hover:bg-green-100 transition-colors"
                        title="Restore attendance"
                    >
                        <ArchiveRestore className="w-4 h-4 text-green-800" />
                    </button>
                ) : (
                    <button
                        onClick={() => setShowArchiveCard(true)}
                        className="p-1.5 rounded-md hover:bg-red-100 transition-colors"
                        title="Archive attendance"
                    >
                        <Archive className="w-4 h-4 text-red-800" />
                    </button>
                )}
            </div>
            
            {showUpdateCard && (
                <UpdateAttendanceCard attendance={attendance} studentName={user?.username ?? "this student"} onUpdated={(updated) => { onUpdated(updated); setShowUpdateCard(false); }}
                setShowNotification={setShowNotification} onSetNotif={onSetNotif} onClose={() => setShowUpdateCard(false)} />
            )}
            
            {showArchiveCard && (
                <ArchiveAttendanceCard attendanceId={attendance.id!} username={user?.username ?? "this student"} onArchived={(attendance) => { onArchived?.(attendance); setShowArchiveCard(false); }}
                    onClose={() => setShowArchiveCard(false)} setShowNotification={setShowNotification} onSetNotif={onSetNotif} />
            )}
            {showUnarchiveCard && (
                <UnarchiveAttendanceCard attendanceId={attendance.id!} username={user?.username ?? "this student"} onArchived={(attendance) => { onRestored?.(attendance); setShowUnarchiveCard(false); }}
                    onClose={() => setShowUnarchiveCard(false)} setShowNotification={setShowNotification} onSetNotif={onSetNotif} />
            )}
        </div>
    );
};