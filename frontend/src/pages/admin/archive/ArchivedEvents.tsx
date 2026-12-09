import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowUpDown, CalendarDays, Calendars, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { Calendar } from "../../../components/Calendar";
import { Navbar } from "../../../components/Navbar";
import { NotificationCard } from "../../../components/cards/NotificationCard";
import { UnarchiveEventCard } from "../../../components/cards/UnarchiveCards/UnarchiveEventCard";
import { UnarchiveEventsCard } from "../../../components/cards/UnarchiveCards/UnarchiveEventsCard";
import { UpdateEventCard } from "../../../components/cards/UpdateCards/UpdateEventCard";
import { ViewEventCard } from "../../../components/cards/ViewCards/ViewEventCard";
import { ManagementTable } from "../../../components/tables/ManagementTable";
import { SearchBar } from "../../../components/SearchBar";
import { useArchivedEventManagement } from "../../../hooks/useArchivedEventManagement";
import { getAllArchivedEventWithAttendance, getAllEventWithAttendance } from "../../../services/attendance";
import { ApiError } from "../../../services/error";
import type { Event, EventMonth } from "../../../services/events";

type EventSort = "date" | "name" | "location";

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

export const ArchivedEvents = () => {
    const navigate = useNavigate();
    const { error, action, isLoadingMonths, isLoadingEvents, isSearchingEvents, loadMonths, loadMonth, searchEvents, restoreSelected, clearError } = useArchivedEventManagement();
    const [months, setMonths] = useState<EventMonth[]>([]);
    const [selectedMonth, setSelectedMonth] = useState<{ year: number; month: number } | null>(null);
    const [monthEvents, setMonthEvents] = useState<Event[]>([]);
    const [searchedEvents, setSearchedEvents] = useState<Event[]>([]);
    const [searchQuery, setSearchQuery] = useState("");
    const [appliedSearch, setAppliedSearch] = useState("");
    const [isOnSearch, setIsOnSearch] = useState(false);
    const [sortBy, setSortBy] = useState<EventSort>("date");
    const [sortAscending, setSortAscending] = useState(false);
    const [showCalendar, setShowCalendar] = useState(false);
    const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
    const [showViewCard, setShowViewCard] = useState(false);
    const [showUpdateCard, setShowUpdateCard] = useState(false);
    const [showUnarchiveCard, setShowUnarchiveCard] = useState(false);
    const [selectionMode, setSelectionMode] = useState(false);
    const [selectedEventIds, setSelectedEventIds] = useState<string[]>([]);
    const [showBulkRestore, setShowBulkRestore] = useState(false);
    const [notification, setNotification] = useState<{ title: string; message: string } | null>(null);
    const [eventsWithRecords, setEventsWithRecords] = useState<Event[]>([]);
    const [eventsWithArchivedRecords, setEventsWithArchivedRecords] = useState<Event[]>([]);
    const [attendanceRecordsLoaded, setAttendanceRecordsLoaded] = useState(false);
    const [attendanceRecordsError, setAttendanceRecordsError] = useState("");
    const isRestoring = action === "restore";

    useEffect(() => {
        window.scrollTo({ top: 0, left: 0 });
        void loadMonths().then(setMonths).catch(() => undefined);
        const loadAttendanceRecords = async () => {
            const loadRecords = async (fetchRecords: () => Promise<{ events: Event[] }>) => {
                try {
                    return (await fetchRecords()).events;
                } catch (cause) {
                    if (cause instanceof ApiError && cause.status === 404) return [];
                    throw cause;
                }
            };
            try {
                const [active, archived] = await Promise.all([
                    loadRecords(getAllEventWithAttendance),
                    loadRecords(getAllArchivedEventWithAttendance),
                ]);
                setEventsWithRecords(active);
                setEventsWithArchivedRecords(archived);
                setAttendanceRecordsLoaded(true);
            } catch (cause) {
                setAttendanceRecordsError(cause instanceof ApiError ? cause.message : "Unable to load event attendance records.");
                console.error("Unable to load event attendance records:", cause);
            }
        };
        void loadAttendanceRecords();
    }, [loadMonths]);

    useEffect(() => {
        if (!appliedSearch) return;
        let isCurrentSearch = true;
        void searchEvents(appliedSearch)
            .then((events) => {
                if (isCurrentSearch) setSearchedEvents(events);
            })
            .catch(() => {
                if (isCurrentSearch) setSearchedEvents([]);
            });
        return () => {
            isCurrentSearch = false;
        };
    }, [appliedSearch, searchEvents]);

    const visibleMonths = useMemo(() => {
        if (!appliedSearch) return months;
        const query = appliedSearch.toLocaleLowerCase();
        return months.filter((month) => monthName(month.month, month.year).toLocaleLowerCase().includes(query));
    }, [appliedSearch, months]);

    const showingSearchResults = Boolean(appliedSearch);
    const showingEventList = showingSearchResults || Boolean(selectedMonth);
    const visibleEvents = useMemo(() => {
        return [...(showingSearchResults ? searchedEvents : monthEvents)]
            .sort((left, right) => {
                const comparison = sortBy === "name"
                    ? left.eventName.localeCompare(right.eventName)
                    : sortBy === "location"
                        ? left.eventLocation.localeCompare(right.eventLocation)
                        : `${left.eventDate}T${left.eventStartTime ?? ""}`.localeCompare(`${right.eventDate}T${right.eventStartTime ?? ""}`);
                return sortAscending ? comparison : -comparison;
            });
    }, [monthEvents, searchedEvents, showingSearchResults, sortAscending, sortBy]);

    const selectMonth = async (month: EventMonth) => {
        clearError();
        setSelectedMonth({ year: month.year, month: month.month });
        setSearchQuery("");
        setAppliedSearch("");
        setIsOnSearch(false);
        setSelectionMode(false);
        setSelectedEventIds([]);
        try {
            setMonthEvents(await loadMonth(month.year, month.month));
        } catch {
            setMonthEvents([]);
        }
    };

    const returnToMonths = () => {
        setSelectedMonth(null);
        setMonthEvents([]);
        setSearchQuery("");
        setAppliedSearch("");
        setIsOnSearch(false);
        setSelectionMode(false);
        setSelectedEventIds([]);
        clearError();
    };

    const handleSearch = () => {
        const query = searchQuery.trim();
        setAppliedSearch(query);
        setIsOnSearch(Boolean(query));
        setSelectionMode(false);
        setSelectedEventIds([]);
    };

    const clearSearch = () => {
        setSearchQuery("");
        setAppliedSearch("");
        setIsOnSearch(false);
        setSelectionMode(false);
        setSelectedEventIds([]);
        clearError();
    };

    const toggleSort = (field: EventSort) => {
        if (sortBy === field) setSortAscending((current) => !current);
        else {
            setSortBy(field);
            setSortAscending(true);
        }
    };

    const visibleIds = visibleEvents.map((event) => event.id);
    const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedEventIds.includes(id));

    const toggleEventSelection = (id: string) => {
        setSelectionMode(true);
        setSelectedEventIds((current) => {
            const next = current.includes(id) ? current.filter((eventId) => eventId !== id) : [...current, id];
            if (next.length === 0) setSelectionMode(false);
            return next;
        });
    };

    const refreshCurrentMonth = async () => {
        try {
            const refreshedMonths = await loadMonths();
            setMonths(refreshedMonths);
            if (appliedSearch) setSearchedEvents(await searchEvents(appliedSearch));
            if (!selectedMonth) return;
            const refreshedEvents = await loadMonth(selectedMonth.year, selectedMonth.month);
            setMonthEvents(refreshedEvents);
            if (!refreshedMonths.some((month) => month.year === selectedMonth.year && month.month === selectedMonth.month)) {
                setSelectedMonth(null);
                setMonthEvents([]);
            }
        } catch {
            setMonthEvents([]);
        }
    };

    const confirmBulkRestore = async () => {
        if (selectedEventIds.length === 0 || isRestoring) return;
        try {
            const result = await restoreSelected(selectedEventIds);
            setShowBulkRestore(false);
            setSelectionMode(false);
            setSelectedEventIds([]);
            await refreshCurrentMonth();
            setNotification({
                title: "Events restored",
                message: `${result.restoredCount} event${result.restoredCount === 1 ? "" : "s"} restored.`,
            });
        } catch {
            // The management hook exposes the request error in the confirmation card.
        }
    };

    const handleUpdatedEvent = async (updatedEvent: Event) => {
        setSelectedEvent(updatedEvent);
        setShowUpdateCard(false);
        setShowViewCard(true);
        await refreshCurrentMonth();
        setNotification({ title: "Event updated", message: `${updatedEvent.eventName} was updated successfully.` });
    };

    return (
        <div className="min-h-screen bg-slate-100">
            <Navbar dashPath="/admin-dashboard" profilePath="/admin-profile" />
            <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
                <button onClick={() => navigate("/admin-dashboard")} className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950">
                    <ArrowLeft size={17} /> Admin dashboard
                </button>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h2 className="text-2xl font-bold tracking-tight text-slate-950">Archived events</h2>
                        <p className="mt-1 text-sm text-slate-600">Choose a month to view and restore archived events.</p>
                    </div>
                    <div className="flex flex-row gap-2 sm:items-center">
                        <button onClick={() => navigate("/manage-events")} className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                            <Calendars size={17} /> Manage Events
                        </button>
                        <button onClick={() => setShowCalendar((current) => !current)} className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                            <CalendarDays size={17} /> Calendar
                        </button>
                    </div>
                </div>

                {error && !showBulkRestore && <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
                {attendanceRecordsError && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{attendanceRecordsError}</p>}
                {showCalendar && <Calendar isAdmin isArchived refreshEvents={monthEvents} onClose={() => setShowCalendar(false)} />}

                <section className="mt-6">
                    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                        {selectedMonth && (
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
                                placeholder="Search archived events..."
                            />
                        </div>
                        {(showingSearchResults || selectedMonth) && <h3 className="text-lg font-semibold text-slate-900 sm:ml-auto">{selectedMonth && !showingSearchResults ? monthName(selectedMonth.month, selectedMonth.year) : "Search results"}</h3>}
                    </div>

                    {!showingEventList ? (
                        isLoadingMonths ? (
                            <p className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Loading archived months...</p>
                        ) : visibleMonths.length === 0 ? (
                            <p className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                                {appliedSearch ? "No months match your search." : "No archived events are available."}
                            </p>
                        ) : (
                            <ManagementTable
                                headers={<tr><th className="px-4 py-3">Month</th><th className="px-4 py-3">Archived events</th><th className="px-4 py-3">Actions</th></tr>}
                                minWidth="min-w-[600px]"
                            >
                                {visibleMonths.map((month) => (
                                    <tr key={`${month.year}-${month.month}`} className="align-middle hover:bg-slate-100">
                                        <td className="px-4 py-4 font-semibold text-slate-900">{monthName(month.month, month.year)}</td>
                                        <td className="px-4 py-4 text-slate-700">{month.eventCount} event{month.eventCount === 1 ? "" : "s"}</td>
                                        <td className="px-4 py-4">
                                            <button onClick={() => void selectMonth(month)} className=" inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-white">
                                                View events <ChevronRight size={14} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </ManagementTable>
                        )
                    ) : (showingSearchResults ? isSearchingEvents : isLoadingEvents) ? (
                        <p className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Loading archived events...</p>
                    ) : visibleEvents.length === 0 ? (
                        <p className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                            {showingSearchResults ? "No archived events match your search." : "No archived events are available for this month."}
                        </p>
                    ) : (
                        <ManagementTable
                            minWidth="min-w-[900px]"
                            headers={
                                <tr>
                                    <th className="w-12 px-4 py-3">
                                        <input aria-label="Select all visible archived events" type="checkbox" checked={allVisibleSelected} onChange={() => {
                                            setSelectionMode(!allVisibleSelected);
                                            setSelectedEventIds(allVisibleSelected ? [] : visibleIds);
                                        }} className="h-4 w-4 rounded border-slate-300 accent-slate-900" />
                                    </th>
                                    <th className="px-4 py-3"><button onClick={() => toggleSort("name")} className="inline-flex items-center gap-1">Event <ArrowUpDown size={13} /></button></th>
                                    <th className="px-4 py-3"><button onClick={() => toggleSort("date")} className="inline-flex items-center gap-1">Date &amp; time (PHT) <ArrowUpDown size={13} /></button></th>
                                    <th className="px-4 py-3"><button onClick={() => toggleSort("location")} className="inline-flex items-center gap-1">Location <ArrowUpDown size={13} /></button></th>
                                    <th className="px-4 py-3">Actions</th>
                                </tr>
                            }
                        >
                            {selectionMode && (
                                <tr>
                                    <td colSpan={5} className="border-b border-slate-200 bg-slate-50 px-4 py-3">
                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                            <div className="flex flex-wrap items-center gap-3">
                                                <span className="text-sm font-semibold text-slate-800">{selectedEventIds.length} selected</span>
                                                <button onClick={() => setSelectedEventIds(allVisibleSelected ? [] : visibleIds)} className="text-sm font-medium text-slate-700 underline underline-offset-2">
                                                    {allVisibleSelected ? "Deselect all" : "Select all"}
                                                </button>
                                                <button onClick={() => { setSelectedEventIds([]); setSelectionMode(false); }} className="text-sm font-medium text-slate-600 hover:text-slate-900">Cancel selection</button>
                                            </div>
                                            <button disabled={selectedEventIds.length === 0 || isRestoring} onClick={() => setShowBulkRestore(true)} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">
                                                <RotateCcw size={15} /> Restore selected
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            )}
                            {visibleEvents.map((event) => (
                                <tr key={event.id} className={`align-middle transition-colors hover:bg-slate-50 ${selectedEventIds.includes(event.id) ? "bg-slate-100" : ""}`}>
                                    <td className="px-4 py-4">
                                        <input aria-label={`Select ${event.eventName}`} type="checkbox" checked={selectedEventIds.includes(event.id)} disabled={isRestoring} onChange={() => toggleEventSelection(event.id)} className="h-4 w-4 rounded border-slate-300 accent-slate-900" />
                                    </td>
                                    <td className="px-4 py-4">
                                        <p className="font-semibold text-slate-900">{event.eventName}</p>
                                        {event.eventDescription && <p className="mt-1 max-w-md truncate text-slate-500">{event.eventDescription}</p>}
                                    </td>
                                    <td className="px-4 py-4 text-slate-700">
                                        {formatEventDate(event.eventDate)}{" "}
                                        <span className="whitespace-nowrap text-slate-500">
                                            {event.eventStartTime?.slice(0, 5) ?? "Time not set"}
                                            {event.eventEndTime ? `–${event.eventEndTime.slice(0, 5)} PHT` : ""}
                                        </span>
                                        {event.endedAt && <span className="ml-2 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">Ended early</span>}
                                    </td>
                                    <td className="px-4 py-4 text-slate-700">{event.eventLocation}</td>
                                    <td className="px-4 py-4">
                                        <div className="flex gap-2">
                                            <button onClick={() => { setSelectedEvent(event); setShowViewCard(true); }} className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-blue-900 hover:bg-white">View</button>
                                            <button onClick={() => { setSelectedEvent(event); setShowUpdateCard(true); }} disabled={!attendanceRecordsLoaded} className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-blue-900 hover:bg-white disabled:opacity-50">Edit</button>
                                            <button onClick={() => { setSelectedEvent(event); setShowUnarchiveCard(true); }} disabled={isRestoring} className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-green-900 hover:bg-white disabled:opacity-50">
                                                <RotateCcw size={13} /> Restore
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </ManagementTable>
                    )}
                </section>
            </main>

            {showViewCard && selectedEvent && <ViewEventCard event={selectedEvent} onUpdate={() => { setShowViewCard(true); setShowUpdateCard(true); }} onClose={() => setShowViewCard(false)} />}
            {showUpdateCard && selectedEvent && <UpdateEventCard
                event={selectedEvent}
                isDisabled={!attendanceRecordsLoaded || eventsWithRecords.some((item) => item.id === selectedEvent.id) || eventsWithArchivedRecords.some((item) => item.id === selectedEvent.id)}
                onUpdated={(updatedEvent) => void handleUpdatedEvent(updatedEvent)}
                setShowNotification={() => undefined}
                onSetNotif={() => undefined}
                onClose={() => setShowUpdateCard(false)}
            />}
            {showUnarchiveCard && selectedEvent && <UnarchiveEventCard
                id={selectedEvent.id}
                eventName={selectedEvent.eventName}
                onRestored={() => { setShowUnarchiveCard(false); void refreshCurrentMonth(); }}
                setShowNotification={(show) => {
                    if (show) setNotification({ title: "Event restored", message: `${selectedEvent.eventName} was restored.` });
                }}
                onSetNotif={(value) => {
                    if (typeof value === "function") {
                        setNotification((current) => value(current ?? { title: "", message: "" }));
                    } else {
                        setNotification(value);
                    }
                }}
                onClose={() => setShowUnarchiveCard(false)}
            />}
            {showBulkRestore && <UnarchiveEventsCard
                count={selectedEventIds.length}
                isSubmitting={isRestoring}
                error={error}
                onConfirm={() => void confirmBulkRestore()}
                onClose={() => { if (!isRestoring) { setShowBulkRestore(false); clearError(); } }}
            />}
            {notification && <NotificationCard title={notification.title} message={notification.message} onClose={() => setNotification(null)} />}
        </div>
    );
};
