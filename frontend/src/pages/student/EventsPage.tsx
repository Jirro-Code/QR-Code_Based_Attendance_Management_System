import { useEffect, useState } from "react";
import { Ellipsis, CalendarDays } from "lucide-react";
import { Header } from "../../components/Header";
import { SearchBar } from "../../components/SearchBar";
import { EventCard } from "../../components/cards/EventCard";
import { ViewEventCard } from "../../components/cards/ViewCards/ViewEventCard";
import { EventFilterOptions } from "../../components/Filters/EventFilter";
import { Calendar } from "../../components/Calendar";
import { getAllEvents, type Event } from "../../services/events";
import { ApiError } from "../../services/error";
import { getManilaDate } from "../../utils/eventSchedule";

export const EventsPage = () => {
    useEffect(() => {
        window.scrollTo({ top: 0, left: 0 });
    }, []);

    const [error, setError] = useState("");
    const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
    const [allEvents, setAllEvents] = useState<Event[]>([]);
    const [eventArray, setEventArray] = useState<Event[]>([]);
    const [searchQuery, setSearchQuery] = useState("");
    const [isOnSearch, setIsOnSearch] = useState(false);
    const [showViewCard, setShowViewCard] = useState(false);
    const [showFilter, setShowFilter] = useState(false);
    const [showCalendar, setShowCalendar] = useState(false);
    const [selectedOrder, setSelectedOrder] = useState<"A-Z" | "Z-A" | null>(null);
    const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
    const [selectedYear, setSelectedYear] = useState<string | null>(null);
    const [selectedByTime, setSelectedByTime] = useState<"latest" | "earliest" | null>(null);

    useEffect(() => {
        const fetchEvents = async () => {
            try {
                const response = await getAllEvents();
                const events = response.events as Event[];
                const upcoming = events.filter((event) => event.eventDate >= getManilaDate() && !event.isArchived);
                setAllEvents(events);
                setEventArray(upcoming);
            } catch (cause) {
                if (cause instanceof ApiError && cause.status === 404) {
                    setAllEvents([]);
                    setEventArray([]);
                    return;
                }
                setError(cause instanceof ApiError ? cause.message : "Failed to fetch events.");
                console.error("Error fetching events:", cause);
            }
        };
        void fetchEvents();
    }, []);

    const months = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December",
    ];

    const applyAllFilters = (
        order: "A-Z" | "Z-A" | null,
        month: string | null,
        year: string | null,
        byTime: "latest" | "earliest" | null,
        query: string,
    ) => {
        setError("");
        let result = allEvents.filter((event) => event.eventDate >= getManilaDate() && !event.isArchived);
        const normalizedQuery = query.trim().toLocaleLowerCase();
        if (normalizedQuery) {
            result = result.filter((event) => [
                event.eventName,
                event.eventLocation,
                event.eventDescription ?? "",
            ].some((value) => value.toLocaleLowerCase().includes(normalizedQuery)));
        }

        if (month && year) {
            const monthIndex = months.indexOf(month);
            result = monthIndex < 0 ? [] : result.filter((event) => {
                const [eventYear, eventMonth] = event.eventDate.split("-").map(Number);
                return eventYear === Number(year) && eventMonth === monthIndex + 1;
            });
        } else if (month) {
            const monthIndex = months.indexOf(month) + 1;
            result = result.filter((event) => Number(event.eventDate.split("-")[1]) === monthIndex);
        } else if (year) {
            result = result.filter((event) => Number(event.eventDate.split("-")[0]) === Number(year));
        }

        if (order) {
            result.sort((left, right) => order === "A-Z"
                ? left.eventName.localeCompare(right.eventName)
                : right.eventName.localeCompare(left.eventName));
        }
        if (byTime) {
            result.sort((left, right) => {
                const leftSchedule = `${left.eventDate}T${left.eventStartTime ?? ""}`;
                const rightSchedule = `${right.eventDate}T${right.eventStartTime ?? ""}`;
                return byTime === "latest"
                    ? rightSchedule.localeCompare(leftSchedule)
                    : leftSchedule.localeCompare(rightSchedule);
            });
        }
        setEventArray(result);
    };

    const handleApplyFilters = async (
        sortAlphabetical: "A-Z" | "Z-A" | null,
        month: string | null,
        year: string | null,
        byTime: "latest" | "earliest" | null,
    ) => {
        setSelectedOrder(sortAlphabetical);
        setSelectedMonth(month);
        setSelectedYear(year);
        setSelectedByTime(byTime);
        applyAllFilters(sortAlphabetical, month, year, byTime, isOnSearch ? searchQuery : "");
    };

    const handleSearch = () => {
        const query = searchQuery.trim();
        setIsOnSearch(Boolean(query));
        applyAllFilters(selectedOrder, selectedMonth, selectedYear, selectedByTime, query);
    };

    const handleClearSearch = () => {
        setSearchQuery("");
        setIsOnSearch(false);
        setShowViewCard(false);
        applyAllFilters(selectedOrder, selectedMonth, selectedYear, selectedByTime, "");
    };

    return (
        <div className="min-h-screen bg-slate-100">
            <Header title="Upcoming Events" path="/student-dashboard" />
            <main className="max-w-full p-6">
                <SearchBar
                    handleSearch={handleSearch}
                    setSearchQuery={setSearchQuery}
                    searchQuery={searchQuery}
                    handleClearSearch={handleClearSearch}
                    isOnSearch={isOnSearch}
                    handleFilterClick={() => setShowFilter(true)}
                />
                {showCalendar && <Calendar isAdmin={false} onClose={() => setShowCalendar(false)} refreshEvents={eventArray} />}
                {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}

                <div className="mb-3 mt-3 flex items-center justify-between">
                    <button aria-label="Toggle event calendar" onClick={() => setShowCalendar((current) => !current)}>
                        <CalendarDays className="h-5 w-5" />
                    </button>
                    {!isOnSearch && <button aria-label="Open event filters" onClick={() => setShowFilter(true)}><Ellipsis className="h-5 w-5" /></button>}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                    {eventArray.length > 0 ? eventArray.map((event) => (
                        <EventCard
                            key={event.id}
                            event={event}
                            onLoadView={() => {
                                setSelectedEvent(event);
                                setShowViewCard(true);
                            }}
                            isOnArchivedPage={false}
                            isAdmin={false}
                        />
                    )) : <p className="col-span-full py-10 text-center text-sm text-slate-500">No upcoming events found.</p>}
                </div>
                {showFilter && (
                    <EventFilterOptions
                        onClose={() => setShowFilter(false)}
                        onApplyFilters={handleApplyFilters}
                        selectedOrder={selectedOrder}
                        setSelectedOrder={setSelectedOrder}
                        selectedMonth={selectedMonth}
                        setSelectedMonth={setSelectedMonth}
                        selectedYear={selectedYear}
                        setSelectedYear={setSelectedYear}
                        selectedByTime={selectedByTime}
                        setSelectedByTime={setSelectedByTime}
                    />
                )}
                {showViewCard && selectedEvent && <ViewEventCard event={selectedEvent} onClose={() => setShowViewCard(false)} />}
            </main>
        </div>
    );
};
