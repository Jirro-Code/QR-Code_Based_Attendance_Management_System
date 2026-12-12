import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { CalendarDays, ChevronLeft, ChevronRight, ArrowUpDown, ArrowLeft } from "lucide-react";
import { SearchBar } from "../../components/SearchBar";
import { ViewEventCard } from "../../components/cards/ViewCards/ViewEventCard";
import { Calendar } from "../../components/Calendar";
import { ManagementTable } from "../../components/tables/ManagementTable";
import { getStudentEvents, type Event } from "../../services/events";
import { ApiError } from "../../services/error";
import { getSelf, type User } from "../../services/users";
import { formatPhtTime, getEventStatus, getManilaDate } from "../../utils/eventSchedule";
import { useEventStatusClock } from "../../hooks/useEventStatusClock";
import { Navbar } from "../../components/Navbar";
import { useNavigate } from "react-router-dom";

type EventSort = "date" | "name" | "location";
type MonthSummary = { year: number; month: number; eventCount: number };

const monthName = (month: number, year: number) =>
    new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-PH", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
    });

const formatEventDate = (date: string) => {
    const [year, month, day] = date.split("-").map(Number);
    return new Date(year, month - 1, day).toLocaleDateString("en-PH", {
        year: "numeric",
        month: "short",
        day: "numeric",
    });
};

export const EventsPage = () => {
    const navigate = useNavigate();
    const now = useEventStatusClock();
    const location = useLocation();
    const [student] = useState<Partial<User>>(() => (location.state?.student as User) || {});
    const [error, setError] = useState("");
    const [isLoading, setIsLoading] = useState(true);
    const [upcomingEvents, setUpcomingEvents] = useState<Event[]>([]);
    const [selectedMonth, setSelectedMonth] = useState<{ year: number; month: number } | null>(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [appliedSearch, setAppliedSearch] = useState("");
    const [isOnSearch, setIsOnSearch] = useState(false);
    const [sortBy, setSortBy] = useState<EventSort>("date");
    const [sortAscending, setSortAscending] = useState(false);
    const [showCalendar, setShowCalendar] = useState(false);
    const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
    const [showViewCard, setShowViewCard] = useState(false);

    useEffect(() => {
        window.scrollTo({ top: 0, left: 0 });
        const fetchEvents = async () => {
            try {
                let studentId = student.studentId;
                if (!studentId) {
                    const data = await getSelf() as Partial<User> & { user?: Partial<User> };
                    studentId = (data.user ?? data).studentId;
                }
                if (!studentId) {
                    setError("Unable to identify the student.");
                    return;
                }
                const response = await getStudentEvents(studentId);
                const today = getManilaDate();
                setUpcomingEvents(response.events.filter((event) => event.eventDate >= today && !event.isArchived));
            } catch (cause) {
                if (cause instanceof ApiError && cause.status === 404) {
                    setUpcomingEvents([]);
                    return;
                }
                setError(cause instanceof ApiError ? cause.message : "Failed to fetch events.");
                console.error("Error fetching events:", cause);
            } finally {
                setIsLoading(false);
            }
        };
        void fetchEvents();
    }, []);

    const months = useMemo<MonthSummary[]>(() => {
        const counts = new Map<string, MonthSummary>();
        upcomingEvents.forEach((event) => {
            const [year, month] = event.eventDate.split("-").map(Number);
            const key = `${year}-${month}`;
            const existing = counts.get(key);
            if (existing) existing.eventCount += 1;
            else counts.set(key, { year, month, eventCount: 1 });
        });
        return [...counts.values()].sort((a, b) => a.year - b.year || a.month - b.month);
    }, [upcomingEvents]);

    const showingSearchResults = Boolean(appliedSearch);
    const showingEventList = showingSearchResults || Boolean(selectedMonth);

    const visibleEvents = useMemo(() => {
        let source = upcomingEvents;
        if (showingSearchResults) {
            const query = appliedSearch.toLocaleLowerCase();
            source = source.filter((event) => [
                event.eventName,
                event.eventLocation,
                event.eventDescription ?? "",
            ].some((value) => value.toLocaleLowerCase().includes(query)));
        } else if (selectedMonth) {
            source = source.filter((event) => {
                const [year, month] = event.eventDate.split("-").map(Number);
                return year === selectedMonth.year && month === selectedMonth.month;
            });
        }
        return [...source].sort((left, right) => {
            const comparison = sortBy === "name"
                ? left.eventName.localeCompare(right.eventName)
                : sortBy === "location"
                    ? left.eventLocation.localeCompare(right.eventLocation)
                    : `${left.eventDate}T${left.eventStartTime ?? ""}`.localeCompare(`${right.eventDate}T${right.eventStartTime ?? ""}`);
            return sortAscending ? comparison : -comparison;
        });
    }, [upcomingEvents, showingSearchResults, appliedSearch, selectedMonth, sortBy, sortAscending]);

    const selectMonth = (month: MonthSummary) => {
        setSelectedMonth({ year: month.year, month: month.month });
        setSearchQuery("");
        setAppliedSearch("");
        setIsOnSearch(false);
    };

    const returnToMonths = () => {
        setSelectedMonth(null);
        setSearchQuery("");
        setAppliedSearch("");
        setIsOnSearch(false);
    };

    const handleSearch = () => {
        const query = searchQuery.trim();
        setAppliedSearch(query);
        setIsOnSearch(Boolean(query));
    };

    const clearSearch = () => {
        setSearchQuery("");
        setAppliedSearch("");
        setIsOnSearch(false);
    };

    const toggleSort = (field: EventSort) => {
        if (sortBy === field) setSortAscending((current) => !current);
        else {
            setSortBy(field);
            setSortAscending(true);
        }
    };

    const openEvent = (event: Event) => {
        setSelectedEvent(event);
        setShowViewCard(true);
    };

    return (
        <div className="min-h-screen bg-slate-100">
            <Navbar dashPath="/student-dashboard" profilePath="/student-profile" />
            <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
                <button onClick={() => navigate("/student-dashboard")} className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950">
                    <ArrowLeft size={17} /> Student dashboard
                </button>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h2 className="text-2xl font-bold tracking-tight text-slate-950">Events</h2>
                        <p className="mt-1 text-sm text-slate-600">Choose a month to view upcoming events.</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button onClick={() => setShowCalendar((current) => !current)} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                            <CalendarDays size={17} /> Calendar
                        </button>
                    </div>
                </div>

                {error && <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}

                {showCalendar && <Calendar isAdmin={false} studentId={student.studentId} refreshEvents={upcomingEvents} onClose={() => setShowCalendar(false)} />}

                <section className="mt-6">
                    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                        {selectedMonth && !showingSearchResults && (
                            <button onClick={returnToMonths} className="inline-flex items-center gap-1 self-start rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                                <ChevronLeft size={17} /> All months
                            </button>
                        )}
                        <div className="w-full sm:max-w-xl">
                            <SearchBar
                                handleSearch={handleSearch}
                                searchQuery={searchQuery}
                                setSearchQuery={setSearchQuery}
                                isOnSearch={isOnSearch}
                                handleClearSearch={clearSearch}
                                placeholder="Search events..."
                            />
                        </div>
                        {(showingSearchResults || selectedMonth) && (
                            <h3 className="text-lg font-semibold text-slate-900 sm:ml-auto">
                                {showingSearchResults || !selectedMonth ? "Search results" : monthName(selectedMonth.month, selectedMonth.year)}
                            </h3>
                        )}
                    </div>

                    {!showingEventList ? (
                        isLoading ? (
                            <p className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Loading available months...</p>
                        ) : (
                            <ManagementTable
                                headers={<tr><th className="bg-blue-900 text-gray-100 px-4 py-3">Month</th><th className=" bg-blue-900 text-gray-100 px-4 py-3">Events</th><th className="bg-blue-900 text-gray-100 px-4 py-3">Actions</th></tr>}
                                minWidth="min-w-[600px]"
                            >
                                {months.length === 0 ? <tr><td colSpan={3} className="px-4 py-10 text-center text-sm text-slate-500">No upcoming events found.</td></tr> : months.map((month) => (
                                    <tr key={`${month.year}-${month.month}`} className="align-middle hover:bg-slate-100">
                                        <td className="px-4 py-4 font-semibold text-slate-900">{monthName(month.month, month.year)}</td>
                                        <td className="px-4 py-4 text-slate-700">{month.eventCount} event{month.eventCount === 1 ? "" : "s"}</td>
                                        <td className="px-4 py-4">
                                            <button onClick={() => selectMonth(month)} className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-white">
                                                View events <ChevronRight size={14} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </ManagementTable>
                        )
                    ) : (
                        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                            <ManagementTable
                                minWidth="min-w-[800px]"
                                headers={
                                    <tr className="bg-blue-900 text-gray-100">
                                        <th className="px-4 py-3"><button onClick={() => toggleSort("name")} className="inline-flex items-center gap-1">Event <ArrowUpDown size={13} /></button></th>
                                        <th className="px-4 py-3"><button onClick={() => toggleSort("date")} className="inline-flex items-center gap-1">Date &amp; time (PHT) <ArrowUpDown size={13} /></button></th>
                                        <th className="px-4 py-3"><button onClick={() => toggleSort("location")} className="inline-flex items-center gap-1">Location <ArrowUpDown size={13} /></button></th>
                                        <th className="px-4 py-3">Actions</th>
                                    </tr>
                                }
                            >
                                {visibleEvents.length === 0 ? (
                                    <tr><td colSpan={4} className="px-4 py-10 text-center text-sm text-slate-500">No records found.</td></tr>
                                ) : visibleEvents.map((event) => {
                                    const status = getEventStatus(event, now);
                                    return (
                                        <tr
                                            key={event.id}
                                            tabIndex={0}
                                            onClick={() => openEvent(event)}
                                            onKeyDown={(keyEvent) => {
                                                if (keyEvent.target === keyEvent.currentTarget && keyEvent.key === "Enter") openEvent(event);
                                            }}
                                            className="cursor-pointer align-middle transition-colors hover:bg-slate-50 focus:outline-none focus-visible:bg-slate-50"
                                        >
                                            <td className="px-4 py-4">
                                                <p className="font-semibold text-slate-900">{event.eventName}</p>
                                                {event.eventDescription && <p className="mt-1 max-w-md truncate text-slate-500">{event.eventDescription}</p>}
                                            </td>
                                            <td className="px-4 py-4 text-slate-700">
                                                {formatEventDate(event.eventDate)}{" "}
                                                <span className="whitespace-nowrap text-slate-500">
                                                    {formatPhtTime(event.eventStartTime)}
                                                    {event.eventEndTime ? `–${formatPhtTime(event.eventEndTime)} PHT` : ""}
                                                </span>
                                                <span className={`ml-2 inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${status === "Ongoing" ? "bg-emerald-100 text-emerald-800" : status === "Upcoming" ? "bg-blue-100 text-blue-800" : "bg-slate-100 text-slate-700"}`}>
                                                    {event.endedAt ? "Completed early" : status}
                                                </span>
                                            </td>
                                            <td className="px-4 py-4 text-slate-700">{event.eventLocation}</td>
                                            <td className="px-4 py-4">
                                                <button onClick={(clickEvent) => { clickEvent.stopPropagation(); openEvent(event); }} className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-white">View</button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </ManagementTable>
                        </section>
                    )}
                </section>

                {showViewCard && selectedEvent && <ViewEventCard event={selectedEvent} onClose={() => setShowViewCard(false)} />}
            </main>
        </div>
    );
};