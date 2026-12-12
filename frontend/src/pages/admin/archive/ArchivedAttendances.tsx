import { useCallback, useEffect, useMemo, useState } from "react";
import { ArchiveRestore, ArrowLeft, Ellipsis } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { SearchBar } from "../../../components/SearchBar";
import { ManagementTable } from "../../../components/tables/ManagementTable";
import { AttendanceCard } from "../../../components/cards/ViewCards/ViewAttendanceCard";
import { AttendanceFilterOptions } from "../../../components/Filters/AttendanceFilter";
import { getAllArchivedEventWithAttendance, getEventsByStrandsAndSections, type AttendanceEvent } from "../../../services/attendance";
import { formatPhtTime, getEventStatus } from "../../../utils/eventSchedule";
import { useEventStatusClock } from "../../../hooks/useEventStatusClock";
import { Navbar } from "../../../components/Navbar";
import { useAttendanceFilterState } from "../../../hooks/useAttendanceFilterState";

type Period = { year: number; month: number };
type ArchivedMonth = Period & { eventCount: number; attendanceCount: number };

const monthLabel = ({ year, month }: Period) =>
    new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-PH", { month: "long", year: "numeric", timeZone: "UTC" });

const formatDate = (date: string) => {
    const [year, month, day] = date.split("-").map(Number);
    return new Date(year, month - 1, day).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
};

const getPeriod = (date: string): Period => {
    const [year, month] = date.split("-").map(Number);
    return { year, month };
};

export const ArchivedAttendances = () => {
    const navigate = useNavigate();
    const now = useEventStatusClock();
    const [events, setEvents] = useState<AttendanceEvent[]>([]);
    const [selectedPeriod, setSelectedPeriod] = useState<Period | null>(null);
    const [selectedEvent, setSelectedEvent] = useState<AttendanceEvent | null>(null);
    const { selectedStrands, selectedSections, apply: applyFilterState } = useAttendanceFilterState();
    const [searchQuery, setSearchQuery] = useState("");
    const [isOnSearch, setIsOnSearch] = useState(false);
    const [showFilter, setShowFilter] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState("");

    const loadEvents = useCallback(async (strands: string[] = [], sections: string[] = []) => {
        setIsLoading(true);
        setError("");
        try {
            const result = strands.length
                ? await getEventsByStrandsAndSections(strands, sections, true)
                : await getAllArchivedEventWithAttendance();
            setEvents(result.events);
        } catch (cause) {
            setEvents([]);
            setError(cause instanceof Error ? cause.message : "Unable to load archived attendance records.");
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        window.scrollTo({ top: 0, left: 0 });
        void loadEvents();
    }, [loadEvents]);

    const applyFilters = async (strands: string[], sections: string[]) => {
        applyFilterState(strands, sections);
        await loadEvents(strands, sections);
    };

    const months = useMemo<ArchivedMonth[]>(() => {
        const groups = new Map<string, ArchivedMonth>();
        events.forEach((event) => {
            const period = getPeriod(event.eventDate);
            const key = `${period.year}-${period.month}`;
            const group = groups.get(key) ?? { ...period, eventCount: 0, attendanceCount: 0 };
            group.eventCount += 1;
            group.attendanceCount += Number(event.attendanceCount) || 0;
            groups.set(key, group);
        });
        return [...groups.values()].sort((left, right) => right.year - left.year || right.month - left.month);
    }, [events]);

    const visibleEvents = useMemo(() => events.filter((event) => {
        if (selectedPeriod) {
            const period = getPeriod(event.eventDate);
            if (period.year !== selectedPeriod.year || period.month !== selectedPeriod.month) return false;
        }
        if (!isOnSearch || !searchQuery.trim()) return true;
        const query = searchQuery.trim().toLocaleLowerCase();
        return [event.eventName, event.eventLocation, event.eventDate].some((value) => value.toLocaleLowerCase().includes(query));
    }), [events, isOnSearch, searchQuery, selectedPeriod]);

    const handleSearch = () => setIsOnSearch(Boolean(searchQuery.trim()));
    const handleClearSearch = () => {
        setSearchQuery("");
        setIsOnSearch(false);
    };

    const returnToMonths = () => {
        setSelectedPeriod(null);
        setSelectedEvent(null);
        setIsOnSearch(false);
        setSearchQuery("");
    };

    return (
        <div className="min-h-screen bg-slate-100">
            <Navbar dashPath="/admin-dashboard" profilePath="/admin-profile" />
            <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
                <button onClick={() => navigate("/admin-dashboard")} className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950">
                    <ArrowLeft size={17} /> Admin dashboard
                </button>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="text-2xl font-bold text-slate-950">Archived Attendance Records</h1>
                        <p className="mt-1 text-sm text-slate-600">Browse by month, event, and then attendance record.</p>
                    </div>
                    <div className="flex gap-2">
                        <button onClick={() => setShowFilter(true)} aria-label="Open attendance filters" className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"><Ellipsis size={17} /> Filters</button>
                        <button onClick={() => navigate("/manage-attendances")} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"><ArchiveRestore size={16} /> Active attendance</button>
                    </div>
                </div>
                {selectedPeriod && (
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                        <button onClick={returnToMonths} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-950"><ArrowLeft size={17} /> Attendance months</button>
                        <div className="flex w-full max-w-2xl items-center gap-2">
                            <div className="min-w-0 flex-1">
                                <SearchBar handleSearch={handleSearch} setSearchQuery={setSearchQuery} searchQuery={searchQuery} isOnSearch={isOnSearch} handleClearSearch={handleClearSearch} placeholder="Search events in this month..." />
                            </div>
                        </div>
                    </div>
                )}
                {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}

                {isLoading ? <p className="mt-6 rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Loading archived attendance records...</p>
                    : !selectedPeriod ? (
                        <section className="mt-5">
                            <ManagementTable headers={<tr><th className="bg-gray-500 text-gray-50 px-5 py-3">Month and year</th><th className="bg-gray-500 text-gray-50 px-5 py-3">Events</th><th className="bg-gray-500 text-gray-50 px-5 py-3">Attendance records</th><th className="bg-gray-500 text-gray-50 px-5 py-3">Actions</th></tr>}>
                                {months.length === 0 ? <tr><td colSpan={4} className="px-5 py-10 text-center text-sm text-slate-500">{error ? "Unable to load archived attendance records." : "No records found."}</td></tr> : months.map((month) => <tr onClick={() => void setSelectedPeriod({ year: month.year, month: month.month })} key={`${month.year}-${month.month}`} className="hover:bg-slate-50">
                                    <td className="px-5 py-4 font-semibold text-slate-900">{monthLabel(month)}</td>
                                    <td className="px-5 py-4 text-slate-700">{month.eventCount}</td>
                                    <td className="px-5 py-4 text-slate-700">{month.attendanceCount}</td>
                                    <td className="px-5 py-4"><button onClick={() => setSelectedPeriod({ year: month.year, month: month.month })} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-white">View events</button></td>
                                </tr>)}
                            </ManagementTable>
                        </section>
                    ) : (
                        <section className="mt-5">
                            <h2 className="mb-3 text-lg font-semibold text-slate-900">{monthLabel(selectedPeriod)}</h2>
                            <ManagementTable minWidth="min-w-[1050px]" headers={<tr>
                                <th className="bg-gray-500 text-gray-50 px-5 py-3">Event</th><th className="bg-gray-500 text-gray-50 px-5 py-3">Location</th><th className="bg-gray-500 text-gray-50 px-5 py-3">Date</th><th className="bg-gray-500 text-gray-50 px-5 py-3">Start</th><th className="bg-gray-500 text-gray-50 px-5 py-3">End</th><th className="bg-gray-500 text-gray-50 px-5 py-3">Attendance</th><th className="bg-gray-500 text-gray-50 px-5 py-3">Status</th><th className="bg-gray-500 text-gray-50 px-5 py-3">Actions</th>
                            </tr>}>
                                {visibleEvents.length === 0 ? <tr><td colSpan={8} className="px-5 py-10 text-center text-sm text-slate-500">{error ? "Unable to load archived attendance records." : "No records found."}</td></tr> : visibleEvents.map((event) => {
                                    const status = getEventStatus(event, now);
                                    return <tr key={event.id} onClick={() => { setSelectedEvent(event) }} className="hover:bg-slate-50">
                                        <td className="px-5 py-4 font-semibold text-slate-900">{event.eventName}</td>
                                        <td className="px-5 py-4 text-slate-700">{event.eventLocation}</td>
                                        <td className="px-5 py-4 text-slate-700">{formatDate(event.eventDate)}</td>
                                        <td className="px-5 py-4 text-slate-700">{formatPhtTime(event.eventStartTime)}</td>
                                        <td className="px-5 py-4 text-slate-700">{formatPhtTime(event.eventEndTime)}</td>
                                        <td className="px-5 py-4 text-slate-700">{event.attendanceCount}</td>
                                        <td className="px-5 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status === "Ongoing" ? "bg-emerald-100 text-emerald-800" : status === "Upcoming" ? "bg-blue-100 text-blue-800" : "bg-slate-100 text-slate-700"}`}>{event.endedAt ? "Completed early" : status}</span></td>
                                        <td className="px-5 py-4"><button onClick={() => setSelectedEvent(event)} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-white">View records</button></td>
                                    </tr>;
                                })}
                            </ManagementTable>
                        </section>
                    )}
            </main>
            {showFilter && <AttendanceFilterOptions onClose={() => setShowFilter(false)} selectedStrands={selectedStrands} selectedSections={selectedSections} onApply={(strands, sections) => void applyFilters(strands, sections)} />}
            {selectedEvent && <AttendanceCard event={selectedEvent} isOnArchive={true} selectedStrands={selectedStrands} selectedSections={selectedSections} onClose={() => setSelectedEvent(null)} onComplete={() => { void loadEvents(selectedStrands, selectedSections); }} />}
        </div>
    );
};
