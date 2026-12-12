import { useEffect, useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useView } from "../../hooks/useView.ts";
import { type Attendance } from "../../services/attendance";
import { type User } from "../../services/users";
import { type Event } from "../../services/events";
import { useCurrentUser } from "../../hooks/useCurrentUser.ts";
import { SelectionField } from "../../components/Input/SelectionField.tsx";
import { Input } from "../../components/Input/Input.tsx";
import { useNavigate } from "react-router-dom";
import { ManagementTable } from "../../components/tables/ManagementTable";
import { Navbar } from "../../components/Navbar.tsx";

type Period = { year: number; month: number };

const MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
];

const monthLabel = ({ year, month }: Period) =>
    new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-PH", { month: "long", year: "numeric", timeZone: "UTC" });

const parseDate = (date?: string) => {
    if (!date) return null;
    const [year, month, day] = date.slice(0, 10).split("-").map(Number);
    if (!year || !month || !day) return null;
    return { year, month, day };
};

const formatDate = (date?: string) => {
    const parsed = parseDate(date);
    if (!parsed) return "-";
    return new Date(parsed.year, parsed.month - 1, parsed.day).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
};

const timeFormatter = new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
});
    


const getMaxDay = (month: string, year: string) => {
    if (!month) return 31;
    const monthNumber = MONTHS.indexOf(month) + 1;
    const yearNumber = year ? Number(year) : 2024; 
    return new Date(yearNumber, monthNumber, 0).getDate();
};

const th = "px-5 py-3 bg-blue-900 text-gray-100";

export const AttendanceHistoryPage = () => {
    useEffect(() => {
        window.scrollTo({ top: 0, left: 0 });
    }, []);
    
    const navigate = useNavigate();
    const [attendanceHistory, setAttendanceHistory] = useState<Attendance[]>([]);
    const [error, setError] = useState<string>("");
    const [isLoading, setIsLoading] = useState(true);
    const [events, setEvents] = useState<Map<string, Partial<Event>>>(new Map());
    const [selectedPeriod, setSelectedPeriod] = useState<Period | null>(null);
    const [month, setMonth] = useState<string>("");
    const [day, setDay] = useState<string>("");
    const [year, setYear] = useState<string>("");
    const { useViewAttendanceByStudentId, useViewEventById } = useView();
    const [student, setStudent] = useState<Partial<User>>({
        id: "",
        username: "",
        studentStrand: "",
        studentSection: "",
        email: "",
        role: "user",
    });

    useCurrentUser("/student-login", setStudent);

    useEffect(() => {
        const studentId = student.id;
        if (!studentId) return;

        const fetchAttendanceHistory = async () => {
            setIsLoading(true);
            try {
                const data = await useViewAttendanceByStudentId(studentId, "/student-login", setError);
                setAttendanceHistory(data);

                const fetchedEvents = await Promise.all(
                    data.map(async (attendance) => {
                        const event = await useViewEventById(attendance.eventId, setError);
                        return [attendance.eventId, event] as const;
                    })
                );

                setEvents(new Map(fetchedEvents));
            } catch (cause) {
                console.error("Error fetching attendance history:", cause);
            } finally {
                setIsLoading(false);
            }
        };

        fetchAttendanceHistory();
    }, [student.id]);

    const maxDay = getMaxDay(month, year);

    const clampDay = (value: string, max: number) => {
        if (!value) return "";
        const parsed = parseInt(value, 10);
        if (Number.isNaN(parsed)) return "";
        return Math.min(Math.max(parsed, 1), max).toString();
    };

    const handleMonthChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
        const nextMonth = event.target.value;
        setMonth(nextMonth);
        setDay((current) => clampDay(current, getMaxDay(nextMonth, year)));
    };

    const handleYearChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
        const nextYear = event.target.value;
        setYear(nextYear);
        setDay((current) => clampDay(current, getMaxDay(month, nextYear)));
    };

    const handleDayChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        setDay(clampDay(event.target.value, maxDay));
    };

    
    const filteredAttendance = useMemo(() => {
        const monthNumber = month ? MONTHS.indexOf(month) + 1 : 0;
        return attendanceHistory
            .filter((attendance) => attendance.isArchived === false)
            .filter((attendance) => {
                if (!year && !monthNumber && !day) return true;
                const date = parseDate(events.get(attendance.eventId)?.eventDate);
                if (!date) return false;
                if (year && date.year !== Number(year)) return false;
                if (monthNumber && date.month !== monthNumber) return false;
                if (day && date.day !== parseInt(day, 10)) return false;
                return true;
            });
    }, [attendanceHistory, events, year, month, day]);

    
    const months = useMemo(() => {
        const grouped = new Map<string, Period & { eventIds: Set<string>; attendanceCount: number }>();
        filteredAttendance.forEach((attendance) => {
            const date = parseDate(events.get(attendance.eventId)?.eventDate);
            if (!date) return;
            const key = `${date.year}-${date.month}`;
            const entry = grouped.get(key) ?? { year: date.year, month: date.month, eventIds: new Set<string>(), attendanceCount: 0 };
            entry.eventIds.add(attendance.eventId);
            entry.attendanceCount += 1;
            grouped.set(key, entry);
        });
        return [...grouped.values()].sort((a, b) => b.year - a.year || b.month - a.month);
    }, [filteredAttendance, events]);

    
    const monthRecords = useMemo(() => {
        if (!selectedPeriod) return [];
        return filteredAttendance.filter((attendance) => {
            const date = parseDate(events.get(attendance.eventId)?.eventDate);
            return date?.year === selectedPeriod.year && date.month === selectedPeriod.month;
        });
    }, [filteredAttendance, events, selectedPeriod]);

    const years = new Array(5).fill(0).map((_, index) => (2026 + index).toString());

    const inputClassName = "mt-1 bg-gray-100 block w-full border border-blue-800 placeholder-blue-800 text-blue-800 rounded-md shadow-sm py-1 px-2 text-sm focus:outline-none focus:ring-blue-900 focus:border-blue-800";
    const selectionClassName = "mt-1 bg-gray-100 block w-full border border-blue-800 text-blue-800 rounded-md shadow-sm py-1 px-2 text-sm focus:outline-none focus:ring-blue-900 focus:border-blue-800";
    
    return (
        <div className="min-h-screen bg-slate-100">
            <Navbar dashPath="/student-dashboard" profilePath="/student-profile" user={student} />
            <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
                <button onClick={() => navigate("/student-dashboard")} className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950">
                    <ArrowLeft size={17} />Student dashboard
                </button>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-950">Attendance Records</h1>
                        <p className="mt-1 text-sm text-slate-600">Browse by month, then view your attendance history.</p>
                    </div>
                    
                    <div className="flex h-9 max-h-9 gap-2">
                        <div className="w-28">
                            <SelectionField id="month-filter" className={selectionClassName} value={month} onChange={handleMonthChange} isRequired={false}
                                placeholder="Month"
                                options={MONTHS}
                            />
                        </div>
                        <div className="w-16">
                            <Input className={inputClassName} type="number" id="day" placeholder="Day" name="day" value={day} onChange={handleDayChange} />
                        </div>
                        <div className="w-24">
                            <SelectionField className={selectionClassName} id="year-filter" value={year} onChange={handleYearChange} isRequired={false}
                                placeholder="Year"
                                options={years}
                            />
                        </div>
                    </div>
                </div>

                {selectedPeriod && (
                    <div className="mt-5">
                        <button onClick={() => setSelectedPeriod(null)} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-950">
                            <ArrowLeft size={17} /> Attendance months
                        </button>
                    </div>
                )}

                {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}

                {isLoading ? (
                    <p className="mt-6 rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Loading attendance history...</p>
                ) : !selectedPeriod ? (
                    <section className="mt-5">
                        <ManagementTable headers={<tr><th className={th}>Month and year</th><th className={th}>Events</th><th className={th}>Attendance records</th><th className={th}>Actions</th></tr>}>
                            {months.length === 0 ? (
                                <tr><td colSpan={4} className="px-5 py-10 text-center text-sm text-slate-500">No records found.</td></tr>
                            ) : months.map((item) => (
                                <tr onClick={() => setSelectedPeriod({ year: item.year, month: item.month })} key={`${item.year}-${item.month}`} className="hover:bg-slate-50">
                                    <td className="px-5 py-4 font-semibold text-slate-900">{monthLabel(item)}</td>
                                    <td className="px-5 py-4 text-slate-700">{item.eventIds.size}</td>
                                    <td className="px-5 py-4 text-slate-700">{item.attendanceCount}</td>
                                    <td className="px-5 py-4">
                                        <button onClick={() => setSelectedPeriod({ year: item.year, month: item.month })} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-white">View records</button>
                                    </td>
                                </tr>
                            ))}
                        </ManagementTable>
                    </section>
                ) : (
                    <section className="mt-5">
                        <h2 className="mb-3 text-lg font-semibold text-slate-900">{monthLabel(selectedPeriod)}</h2>
                        <ManagementTable minWidth="min-w-[800px]" headers={<tr><th className={th}>#</th><th className={th}>Event</th><th className={th}>Date</th><th className={th}>Location</th><th className={th}>Status</th><th className={th}>Time</th></tr>}>
                            {monthRecords.length === 0 ? (
                                <tr><td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">No attendance records found.</td></tr>
                            ) : monthRecords.map((attendance, index) => {
                                const event = events.get(attendance.eventId);
                                return (
                                    <tr key={attendance.id} className="hover:bg-slate-100">
                                        <td className="px-5 py-4 text-slate-700">{index + 1}</td>
                                        <td className="px-5 py-4 font-semibold text-slate-900">{event?.eventName ?? "-"}</td>
                                        <td className="px-5 py-4 text-slate-700">{formatDate(event?.eventDate)}</td>
                                        <td className="px-5 py-4 text-slate-700">{event?.eventLocation ?? "-"}</td>
                                        <td className="px-5 py-4 text-slate-700">{attendance.isLate ? (
                                            <p className="inline-flex items-center gap-1 text-red-800 text-xs font-semibold px-2.5 py-1">Late</p>
                                        ) : (
                                            <p className="inline-flex items-center gap-1 text-green-800 text-xs font-semibold px-2.5 py-1">On Time</p>
                                        )}</td>
                                        <td className="px-5 py-4 text-slate-700">{timeFormatter.format(new Date(attendance.attendedAt))}</td>

                                    </tr>
                                );
                            })}
                        </ManagementTable>
                    </section>
                )}
            </main>
        </div>
    );
};