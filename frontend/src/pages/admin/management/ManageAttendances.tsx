import { Header } from "../../../components/Header.tsx";
import { SearchBar } from "../../../components/SearchBar.tsx";
import { useView } from "../../../hooks/useView.ts";
import { useEffect, useState } from "react";
import { type Event } from "../../../services/events.ts";
import { AttendanceCard } from "../../../components/cards/ViewCards/ViewAttendanceCard.tsx";
import { AttendanceFilterOptions } from "../../../components/Filters/AttendanceFilter.tsx";
import { Ellipsis, Archive } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ManagementTable } from "../../../components/tables/ManagementTable.tsx";

export const ManageAttendances = () => {
    useEffect(() => {
        window.scrollTo({ top: 0, left: 0 });
    }, []);
    const navigate = useNavigate();
    const {
        useViewAllEventsWithAttendanceRecords: viewAllEventsWithAttendanceRecords,
        useSearchEvents: searchEvents,
        useViewEventWithAttendanceByStrandAndSection: viewEventsByStrandAndSection,
    } = useView();
    const [error, setError] = useState<string>("");
    const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
    const [showFilter, setShowFilter] = useState<boolean>(false);
    const [eventArray, setEventArray] = useState<Event[]>([]);
    const [searchQuery, setSearchQuery] = useState<string>("");
    const [isOnSearch, setIsOnSearch] = useState<boolean>(false);
    const [showViewCard, setShowViewCard] = useState<boolean>(false);
    const [selectedOrder, setSelectedOrder] = useState<"A-Z" | "Z-A" | null>(null);
    const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
    const [selectedYear, setSelectedYear] = useState<string | null>(null);
    const [selectedStrand, setSelectedStrand] = useState<string | null>(null);
    const [selectedByTime, setSelectedByTime] = useState<"latest" | "earliest" | null>(null);
    const [selectedBySection, setSelectedBySection] = useState<string | null>(null);
    
    useEffect(() => {
        viewAllEventsWithAttendanceRecords(setEventArray, setError);
    }, [setEventArray, setError, viewAllEventsWithAttendanceRecords]);
    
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
        strandFilter: string | null,
        bySection: string | null,
        byTime: "latest" | "earliest" | null,
        query: string
    ) => {
        setError("");
        
        let result: Event[] = [];
        await viewAllEventsWithAttendanceRecords((allEvents: Event[]) => {
            result = [...allEvents];
        }, setError);
        
        if (strandFilter || bySection) {
            const filteredEvents = await viewEventsByStrandAndSection(strandFilter, bySection, false, setError);
            const filteredIds = new Set(filteredEvents.map((event) => event.id));
            result = result.filter((event) => filteredIds.has(event.id));
        }
        
        if (query.trim() !== "") {
            const searchedEvents = await searchEvents(query.trim(), setError);
            const searchedIds = new Set(searchedEvents.map((event) => event.id));
            result = result.filter((event) => searchedIds.has(event.id));
        }
        
        if (month && year) {
            const monthIndex = MONTHS.indexOf(month);
            if (monthIndex === -1) {
                result = [];
            } else {
                result = result.filter((event) => {
                    const { year: eYear, monthIndex: eMonthIndex } = parseYMD(event.eventDate);
                    return eYear === Number(year) && eMonthIndex === monthIndex;
                });
            }
        }
        else if (month && !year) {
            const monthIndex = MONTHS.indexOf(month);
            result = result.filter((event) => parseYMD(event.eventDate).monthIndex === monthIndex);
        }
        else if (!month && year) {
            result = result.filter((event) => parseYMD(event.eventDate).year === Number(year));
        }
        
        if (order) {
            result.sort((a, b) =>
                order === "A-Z"
                    ? a.eventName.localeCompare(b.eventName)
                    : b.eventName.localeCompare(a.eventName)
            );
        }
        
        if (byTime) {
            result.sort((a, b) =>
                byTime === "latest"
                    ? new Date(b.eventDate).getTime() - new Date(a.eventDate).getTime()
                    : new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime()
            );
        }
        
        setEventArray(result);
    };
    
    const handleApplyFilters = async (
        sortAlphabetical: "A-Z" | "Z-A" | null,
        month: string | null,
        year: string | null,
        strandFilter: string | null,
        bySection: string | null,
        byTime: "latest" | "earliest" | null,
    ) => {
        setSelectedOrder(sortAlphabetical);
        setSelectedMonth(month);
        setSelectedYear(year);
        setSelectedStrand(strandFilter);
        setSelectedBySection(bySection);
        setSelectedByTime(byTime);
        await applyAllFilters(sortAlphabetical, month, year, strandFilter, bySection, byTime, isOnSearch ? searchQuery : "");
    };
    
    const handleSearch = async () => {
        if (searchQuery.trim() === "") {
            setIsOnSearch(false);
            setSearchQuery("");
            await applyAllFilters(selectedOrder, selectedMonth, selectedYear, selectedStrand, selectedBySection, selectedByTime, "");
            return;
        }
        
        setIsOnSearch(true);
        await applyAllFilters(selectedOrder, selectedMonth, selectedYear, selectedStrand, selectedBySection, selectedByTime, searchQuery);
    };
    
    const handleClearSearch = async () => {
        setError("");
        setSearchQuery("");
        setIsOnSearch(false);
        setShowViewCard(false);
        await applyAllFilters(selectedOrder, selectedMonth, selectedYear, selectedStrand, selectedBySection, selectedByTime, "");
    };
    
    const loadViewCard = (event: Event) => {
        setSelectedEvent(event);
        setShowViewCard(true);
    };

    const formatDate = (date: string) => {
        const [year, month, day] = date.split("-").map(Number);
        return new Date(year, month - 1, day).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
    };
    
    
    return(
        <div className="inset-0 min-h-screen bg-slate-100">
            <Header title="Manage Attendances" path="/admin-dashboard" />
            
            <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
                <div className="max-w-xl">
                    <SearchBar handleSearch={handleSearch} setSearchQuery={setSearchQuery} searchQuery={searchQuery} isOnSearch={isOnSearch} handleClearSearch={handleClearSearch} handleFilterClick={() => setShowFilter(true)} placeholder="Search events with attendance..." />
                </div>
                {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <button onClick={() => navigate("/archived-attendances")} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Archive size={16} /> Archived attendance</button>
                    {!isOnSearch && <button onClick={() => setShowFilter(true)} aria-label="Open attendance filters" className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Ellipsis size={17} /> Filters</button>}
                </div>
                <section className="mt-5">
                    {eventArray.length > 0 ? <ManagementTable minWidth="min-w-[900px]" headers={<tr>
                        <th className="px-5 py-3">Event</th><th className="px-5 py-3">Date</th><th className="px-5 py-3">Time (PHT)</th><th className="px-5 py-3">Location</th><th className="px-5 py-3">Actions</th>
                    </tr>}>
                        {eventArray.map((event) => <tr key={event.id}>
                            <td className="px-5 py-4"><p className="font-semibold text-slate-900">{event.eventName}</p><p className="mt-1 text-slate-500">{event.eventDescription}</p></td>
                            <td className="px-5 py-4 text-slate-700">{formatDate(event.eventDate)}</td>
                            <td className="px-5 py-4 text-slate-700">{event.eventStartTime?.slice(0, 5) ?? "—"}{event.eventEndTime ? `–${event.eventEndTime.slice(0, 5)}` : ""}</td>
                            <td className="px-5 py-4 text-slate-700">{event.eventLocation}</td>
                            <td className="px-5 py-4"><button onClick={() => loadViewCard(event)} className="rounded-md border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50">View records</button></td>
                        </tr>)}
                    </ManagementTable> : <p className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">No attendance records found.</p>}
                </section>
                
                {showViewCard && selectedEvent && <AttendanceCard event={selectedEvent} isOnArchive={false} section={selectedBySection} strand={selectedStrand} onClose={() => setShowViewCard(false)} onComplete={() => {applyAllFilters(selectedOrder, selectedMonth, selectedYear, selectedStrand, selectedBySection, selectedByTime,  searchQuery);}} />}
                {showFilter && (
                    <AttendanceFilterOptions
                        onClose={() => setShowFilter(false)}
                        onApplyFilters={handleApplyFilters}
                        selectedOrder={selectedOrder}
                        setSelectedOrder={setSelectedOrder}
                        selectedMonth={selectedMonth}
                        setSelectedMonth={setSelectedMonth}
                        selectedYear={selectedYear}
                        setSelectedYear={setSelectedYear}
                        selectedStrand={selectedStrand}
                        setSelectedStrand={setSelectedStrand}
                        selectedBySection={selectedBySection}
                        setSelectedBySection={setSelectedBySection}
                        selectedByTime={selectedByTime}
                        setSelectedByTime={setSelectedByTime}
                    />
                )}
            </main>
        </div>
    )
}