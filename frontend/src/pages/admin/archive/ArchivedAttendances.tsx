import { Header } from "../../../components/Header.tsx";
import { SearchBar } from "../../../components/SearchBar.tsx";
import { useView } from "../../../hooks/useView.ts";
import { useEffect, useState } from "react";
import { AttendanceCard } from "../../../components/cards/ViewCards/ViewAttendanceCard.tsx";
import { AttendanceFilterOptions } from "../../../components/Filters/AttendanceFilter.tsx";
import { ArchiveRestoreIcon, Ellipsis } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ManagementTable } from "../../../components/tables/ManagementTable.tsx";
import { getAllArchivedEventWithAttendance, getEventsByStrandsAndSections, type AttendanceEvent } from "../../../services/attendance.ts";
import { useAttendanceFilterState } from "../../../hooks/useAttendanceFilterState.ts";

export const ArchivedAttendances = () => {
    useEffect(() => {
        window.scrollTo({ top: 0, left: 0 });
    }, []);
    const navigate = useNavigate();
    const {
        useSearchEvents: searchEvents,
    } = useView();
    const [error, setError] = useState<string>("");
    const [selectedEvent, setSelectedEvent] = useState<AttendanceEvent | null>(null);
    const [showFilter, setShowFilter] = useState<boolean>(false);
    const [eventArray, setEventArray] = useState<AttendanceEvent[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState<string>("");
    const [isOnSearch, setIsOnSearch] = useState<boolean>(false);
    const [showViewCard, setShowViewCard] = useState<boolean>(false);
    const [selectedOrder, setSelectedOrder] = useState<"A-Z" | "Z-A" | null>(null);
    const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
    const [selectedYear, setSelectedYear] = useState<string | null>(null);
    const [selectedByTime, setSelectedByTime] = useState<"latest" | "earliest" | null>(null);
    const { selectedStrands, selectedSections, apply: applyFilterState } = useAttendanceFilterState();

    useEffect(() => {
        let current = true;
        getAllArchivedEventWithAttendance()
            .then(({ events }: { events: AttendanceEvent[] }) => {
                if (current) setEventArray(events);
            })
            .catch((cause: unknown) => {
                if (current) {
                    setEventArray([]);
                    setError(cause instanceof Error ? cause.message : "Unable to load archived attendance records.");
                }
            })
            .finally(() => { if (current) setIsLoading(false); });
        return () => { current = false; };
    }, []);
    
    const MONTHS = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"
    ];
    
    const parseYMD = (dateStr: string) => {
        const [year, month, day] = dateStr.split("-").map(Number);
        return { year, monthIndex: month - 1, day };
    };
    
    const applyAllFilters = async (
        order: "A-Z" | "Z-A" | null,
        month: string | null,
        year: string | null,
        strandFilters: string[],
        sectionFilters: string[],
        byTime: "latest" | "earliest" | null,
        query: string
    ) => {
        setError("");
        setIsLoading(true);
        try {
            const response = await getAllArchivedEventWithAttendance() as { events: AttendanceEvent[] };
            let result = response.events;
            if (strandFilters.length) {
                const filtered = await getEventsByStrandsAndSections(strandFilters, sectionFilters, true);
                result = filtered.events;
            }
            if (query.trim()) {
                const searchedEvents = await searchEvents(query.trim(), setError);
                const searchedIds = new Set(searchedEvents.map((event) => event.id));
                result = result.filter((event) => searchedIds.has(event.id));
            }
            if (month) {
                const monthIndex = MONTHS.indexOf(month);
                result = result.filter((event) => {
                    const date = parseYMD(event.eventDate);
                    return date.monthIndex === monthIndex && (!year || date.year === Number(year));
                });
            } else if (year) {
                result = result.filter((event) => parseYMD(event.eventDate).year === Number(year));
            }
            if (order) {
                result.sort((a, b) => order === "A-Z"
                    ? a.eventName.localeCompare(b.eventName)
                    : b.eventName.localeCompare(a.eventName));
            }
            if (byTime) {
                result.sort((a, b) => byTime === "latest"
                    ? new Date(b.eventDate).getTime() - new Date(a.eventDate).getTime()
                    : new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime());
            }
            setEventArray(result);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Unable to filter archived attendance records.");
            setEventArray([]);
        } finally {
            setIsLoading(false);
        }
    };
    
    const handleApplyFilters = async (
        sortAlphabetical: "A-Z" | "Z-A" | null,
        month: string | null,
        year: string | null,
        strands: string[],
        sections: string[],
        byTime: "latest" | "earliest" | null,
    ) => {
        setSelectedOrder(sortAlphabetical);
        setSelectedMonth(month);
        setSelectedYear(year);
        applyFilterState(strands, sections);
        setSelectedByTime(byTime);
        await applyAllFilters(sortAlphabetical, month, year, strands, sections, byTime, isOnSearch ? searchQuery : "");
    };
    
    const handleSearch = async () => {
        if (searchQuery.trim() === "") {
            setIsOnSearch(false);
            setSearchQuery("");
            await applyAllFilters(selectedOrder, selectedMonth, selectedYear, selectedStrands, selectedSections, selectedByTime, "");
            return;
        }
        
        setIsOnSearch(true);
        await applyAllFilters(selectedOrder, selectedMonth, selectedYear, selectedStrands, selectedSections, selectedByTime, searchQuery);
    };
    
    const handleClearSearch = async () => {
        setError("");
        setSearchQuery("");
        setIsOnSearch(false);
        setShowViewCard(false);
        await applyAllFilters(selectedOrder, selectedMonth, selectedYear, selectedStrands, selectedSections, selectedByTime, "");
    };
    
    const loadViewCard = (event: AttendanceEvent) => {
        setSelectedEvent(event);
        setShowViewCard(true);
    };

    const formatDate = (date: string) => {
        const [year, month, day] = date.split("-").map(Number);
        return new Date(year, month - 1, day).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
    };
    
    
    return(
        <div className="min-h-screen bg-slate-100">
            <Header title="Archived Attendances" path="/manage-attendances" />
            
            <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
                <div className="max-w-xl">
                    <SearchBar handleSearch={handleSearch} setSearchQuery={setSearchQuery} searchQuery={searchQuery} isOnSearch={isOnSearch} handleClearSearch={handleClearSearch} handleFilterClick={() => setShowFilter(true)} placeholder="Search archived attendance events..." />
                </div>
                {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <button onClick={() => navigate("/manage-attendances")} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"><ArchiveRestoreIcon size={16} /> Active attendance</button>
                    <button onClick={() => setShowFilter(true)} aria-label="Open attendance filters" className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Ellipsis size={17} /> Filters</button>
                </div>
                <section className="mt-5">
                    <ManagementTable minWidth="min-w-[1000px]" headers={<tr>
                        <th className="px-5 py-3">Event</th><th className="px-5 py-3">Date</th><th className="px-5 py-3">Time (PHT)</th><th className="px-5 py-3">Location</th><th className="px-5 py-3">Attendance</th><th className="px-5 py-3">Actions</th>
                    </tr>}>
                        {isLoading ? <tr><td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">Loading archived attendance records...</td></tr> : eventArray.length === 0 ? <tr><td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">No records found.</td></tr> : eventArray.map((event) => <tr key={event.id}>
                            <td className="px-5 py-4"><p className="font-semibold text-slate-900">{event.eventName}</p><p className="mt-1 text-slate-500">{event.eventDescription}</p></td>
                            <td className="px-5 py-4 text-slate-700">{formatDate(event.eventDate)}</td>
                            <td className="px-5 py-4 text-slate-700">{event.eventStartTime?.slice(0, 5) ?? "—"}{event.eventEndTime ? `–${event.eventEndTime.slice(0, 5)}` : ""}</td>
                            <td className="px-5 py-4 text-slate-700">{event.eventLocation}</td>
                            <td className="px-5 py-4 text-slate-700">{event.attendanceCount}</td>
                            <td className="px-5 py-4"><button onClick={() => loadViewCard(event)} className="rounded-md border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50">View records</button></td>
                        </tr>)}
                    </ManagementTable>
                </section>
            </main>
            {showViewCard && selectedEvent && <AttendanceCard event={selectedEvent} isOnArchive={true} selectedStrands={selectedStrands} selectedSections={selectedSections} onClose={() => setShowViewCard(false)} onComplete={() => {void applyAllFilters(selectedOrder, selectedMonth, selectedYear, selectedStrands, selectedSections, selectedByTime, searchQuery);}} />}
            {showFilter && (
                <AttendanceFilterOptions
                    onClose={() => setShowFilter(false)}
                    selectedStrands={selectedStrands}
                    selectedSections={selectedSections}
                    onApply={(strands, sections) => void handleApplyFilters(selectedOrder, selectedMonth, selectedYear, strands, sections, selectedByTime)}
                />
            )}
        </div>
    )
}