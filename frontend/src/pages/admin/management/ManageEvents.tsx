import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Archive, CalendarDays, ChevronLeft, ChevronRight, MapPin, Plus, ArrowUpDown, ArrowLeft } from "lucide-react";
import { SearchBar } from "../../../components/SearchBar";
import { EventLocationsCard } from "../../../components/cards/EventCards/EventLocationsCard";
import { LocationDeletionCard } from "../../../components/cards/EventCards/LocationDeletionCard";
import { ArchiveEventsCard } from "../../../components/cards/ArchiveCards/ArchiveEventsCard";
import { ArchiveEventCard } from "../../../components/cards/ArchiveCards/ArchiveEventCard";
import { NotificationCard } from "../../../components/cards/NotificationCard";
import { ViewEventCard } from "../../../components/cards/ViewCards/ViewEventCard";
import { UpdateEventCard } from "../../../components/cards/UpdateCards/UpdateEventCard";
import { Calendar } from "../../../components/Calendar";
import { ManagementTable } from "../../../components/tables/ManagementTable";
import { useEventManagement } from "../../../hooks/useEventManagement";
import { getAllArchivedEventWithAttendance, getAllEventWithAttendance } from "../../../services/attendance";
import { ApiError } from "../../../services/error";
import type { Event, EventLocation, EventMonth } from "../../../services/events";
import { isEventOngoing } from "../../../utils/eventSchedule";
import { Navbar } from "../../../components/Navbar";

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

export const ManageEvents = () => {
    const navigate = useNavigate();
    const {
        error,
        success,
        action,
        isLoadingMonths,
        isLoadingEvents,
        isSearchingEvents,
        isLoadingLocations,
        loadMonths,
        loadMonth,
        searchEvents,
        loadLocations,
        archiveSelected,
        removeLocation,
        clearFeedback,
    } = useEventManagement();
    const [months, setMonths] = useState<EventMonth[]>([]);
    const [selectedMonth, setSelectedMonth] = useState<{ year: number; month: number } | null>(null);
    const [monthEvents, setMonthEvents] = useState<Event[]>([]);
    const [searchedEvents, setSearchedEvents] = useState<Event[]>([]);
    const [searchQuery, setSearchQuery] = useState("");
    const [appliedSearch, setAppliedSearch] = useState("");
    const [isOnSearch, setIsOnSearch] = useState(false);
    const [sortBy, setSortBy] = useState<EventSort>("date");
    const [sortAscending, setSortAscending] = useState(true);
    const [selectionMode, setSelectionMode] = useState(false);
    const [selectedEventIds, setSelectedEventIds] = useState<string[]>([]);
    const [showCalendar, setShowCalendar] = useState(false);
    const [showLocations, setShowLocations] = useState(false);
    const [locations, setLocations] = useState<EventLocation[]>([]);
    const [locationToDelete, setLocationToDelete] = useState<EventLocation | null>(null);
    const [showBulkArchive, setShowBulkArchive] = useState(false);
    const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
    const [showUpdateCard, setShowUpdateCard] = useState(false);
    const [showArchiveCard, setShowArchiveCard] = useState(false);
    const [showViewCard, setShowViewCard] = useState(false);
    const [notification, setNotification] = useState<{ title: string; message: string } | null>(null);
    const [eventsWithRecords, setEventsWithRecords] = useState<Event[]>([]);
    const [eventsWithArchivedRecords, setEventsWithArchivedRecords] = useState<Event[]>([]);
    const [attendanceRecordsLoaded, setAttendanceRecordsLoaded] = useState(false);
    const [attendanceRecordsError, setAttendanceRecordsError] = useState("");
    const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const longPressTriggered = useRef(false);
    const isBusy = action !== null;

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

    const showingSearchResults = Boolean(appliedSearch);
    const showingEventList = showingSearchResults || Boolean(selectedMonth);
    const visibleEvents = useMemo(() => {
        return [...(showingSearchResults ? searchedEvents : monthEvents)].sort((left, right) => {
            const comparison = sortBy === "name"
                ? left.eventName.localeCompare(right.eventName)
                : sortBy === "location"
                    ? left.eventLocation.localeCompare(right.eventLocation)
                    : `${left.eventDate}T${left.eventStartTime ?? ""}`.localeCompare(`${right.eventDate}T${right.eventStartTime ?? ""}`);
            return sortAscending ? comparison : -comparison;
        });
    }, [monthEvents, searchedEvents, showingSearchResults, sortAscending, sortBy]);

    const selectMonth = async (month: EventMonth) => {
        clearFeedback();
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
        clearFeedback();
    };

    const handleSearch = () => {
        const query = searchQuery.trim();
        setAppliedSearch(query);
        setIsOnSearch(Boolean(query));
        setSelectedEventIds([]);
        setSelectionMode(false);
    };

    const clearSearch = () => {
        setSearchQuery("");
        setAppliedSearch("");
        setIsOnSearch(false);
        setSelectedEventIds([]);
        setSelectionMode(false);
        clearFeedback();
    };

    const toggleSelection = (id: string) => {
        setSelectionMode(true);
        setSelectedEventIds((current) => {
            const next = current.includes(id) ? current.filter((eventId) => eventId !== id) : [...current, id];
            if (next.length === 0) setSelectionMode(false);
            return next;
        });
    };


    const startLongPress = (event: React.PointerEvent<HTMLTableRowElement>, id: string) => {
        if (selectionMode || (event.target as HTMLElement).closest("button, input")) return;
        longPressTriggered.current = false;
        longPressTimer.current = setTimeout(() => {
            longPressTriggered.current = true;
            setSelectionMode(true);
            setSelectedEventIds([id]);
        }, 600);
    };

    const clearLongPress = () => {
        if (longPressTimer.current) clearTimeout(longPressTimer.current);
        longPressTimer.current = null;
    };

    const handleRowClick = (event: React.MouseEvent<HTMLTableRowElement>, rowEvent: Event) => {
        if ((event.target as HTMLElement).closest("button, input")) return;
        if (longPressTriggered.current) {
            longPressTriggered.current = false;
            return;
        }
        if (selectionMode) toggleSelection(rowEvent.id);
        else {
            setSelectedEvent(rowEvent);
            setShowViewCard(true);
        }
    };

    const toggleSort = (field: EventSort) => {
        if (sortBy === field) setSortAscending((current) => !current);
        else {
            setSortBy(field);
            setSortAscending(true);
        }
    };

    const refreshCurrentMonth = async () => {
        try {
            setMonths(await loadMonths());
            if (appliedSearch) setSearchedEvents(await searchEvents(appliedSearch));
            if (selectedMonth) setMonthEvents(await loadMonth(selectedMonth.year, selectedMonth.month));
        } catch {
            if (selectedMonth) setMonthEvents([]);
        }
    };

    const openLocations = async () => {
        clearFeedback();
        try {
            setLocations(await loadLocations());
            setShowLocations(true);
        } catch {
            setShowLocations(true);
        }
    };

    const confirmLocationDelete = async () => {
        if (!locationToDelete?.id) return;
        try {
            await removeLocation(locationToDelete.id);
            setLocationToDelete(null);
            setLocations(await loadLocations());
            setMonths(await loadMonths());
        } catch {
            // The event hook exposes the request error in the confirmation card.
        }
    };

    const confirmBulkArchive = async () => {
        try {
            const result = await archiveSelected(selectedEventIds);
            setShowBulkArchive(false);
            setSelectionMode(false);
            setSelectedEventIds([]);
            await refreshCurrentMonth();
            setNotification({ title: "Events archived", message: `${result.archivedCount} selected event${result.archivedCount === 1 ? "" : "s"} archived.` });
        } catch {
            // The event hook exposes the request error in the confirmation card.
        }
    };

    const updateNotification = async (updatedEvent: Event) => {
        setSelectedEvent(updatedEvent);
        setShowUpdateCard(false);
        setShowViewCard(true);
        await refreshCurrentMonth();
        setNotification(updatedEvent.endedAt
            ? { title: "Event ended early", message: `${updatedEvent.eventName} was ended early.` }
            : { title: "Event updated", message: `${updatedEvent.eventName} was updated successfully.` });
    };

    const visibleIds = visibleEvents.map((event) => event.id);
    const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedEventIds.includes(id));

    return (
        <div className="min-h-screen bg-slate-100">
            <Navbar dashPath="/admin-dashboard" profilePath="/admin-profile" />
            <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
                <button onClick={() => navigate("/admin-dashboard")} className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950">
                    <ArrowLeft size={17} /> Admin dashboard
                </button>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h2 className="text-2xl font-bold tracking-tight text-slate-950">Events</h2>
                        <p className="mt-1 text-sm text-slate-600">Choose a month to view and manage scheduled events.</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button onClick={() => navigate("/create-event")} className="inline-flex items-center gap-2 rounded-lg bg-blue-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800">
                            <Plus size={17} /> Create event
                        </button>
                        <button onClick={() => void openLocations()} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                            <MapPin size={17} /> Manage locations
                        </button>
                        <button onClick={() => navigate("/archived-events")} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                            <Archive size={17} /> Archived
                        </button>
                        <button onClick={() => setShowCalendar((current) => !current)} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                            <CalendarDays size={17} /> Calendar
                        </button>
                    </div>
                </div>

                {error && !showBulkArchive && !locationToDelete && <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
                {attendanceRecordsError && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{attendanceRecordsError}</p>}
                {success && <p role="status" className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{success}</p>}

                {showCalendar && <Calendar isAdmin refreshEvents={monthEvents} onClose={() => setShowCalendar(false)} />}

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
                                placeholder="Search events..."
                            />
                        </div>
                        {(showingSearchResults || selectedMonth) && <h3 className="text-lg font-semibold text-slate-900 sm:ml-auto">{showingSearchResults || !selectedMonth ? "Search results" : monthName(selectedMonth.month, selectedMonth.year)}</h3>}
                    </div>

                    {!showingEventList ? (
                        isLoadingMonths ? (
                            <p className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Loading available months...</p>
                        ) : months.length === 0 ? (
                            <p className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                                {appliedSearch ? "No months match your search." : "No scheduled events are available."}
                            </p>
                        ) : (
                            <ManagementTable
                                headers={<tr><th className="px-4 py-3">Month</th><th className="px-4 py-3">Events</th><th className="px-4 py-3">Actions</th></tr>}
                                minWidth="min-w-[600px]"
                            >
                                {months.map((month) => (
                                    <tr key={`${month.year}-${month.month}`} className="align-middle hover:bg-slate-100">
                                        <td className="px-4 py-4 font-semibold text-slate-900">{monthName(month.month, month.year)}</td>
                                        <td className="px-4 py-4 text-slate-700">{month.eventCount} event{month.eventCount === 1 ? "" : "s"}</td>
                                        <td className="px-4 py-4">
                                            <button onClick={() => void selectMonth(month)} className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-white">
                                                View events <ChevronRight size={14} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </ManagementTable>
                        )
                    ) : (
                        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                            {selectionMode && (
                                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3">
                                    <div className="flex flex-wrap items-center gap-3">
                                        <span className="text-sm font-semibold text-slate-800">{selectedEventIds.length} selected</span>
                                        <button onClick={() => setSelectedEventIds(allVisibleSelected ? [] : visibleIds)} className="text-sm font-medium text-slate-700 underline underline-offset-2">
                                            {allVisibleSelected ? "Deselect all" : "Select all"}
                                        </button>
                                        <button onClick={() => { setSelectedEventIds([]); setSelectionMode(false); }} className="text-sm font-medium text-slate-600 hover:text-slate-900">Cancel selection</button>
                                    </div>
                                    <button disabled={selectedEventIds.length === 0 || isBusy} onClick={() => setShowBulkArchive(true)} className="inline-flex items-center gap-2 rounded-lg bg-red-700 px-3 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50">
                                        <Archive size={16} /> Archive selected
                                    </button>
                                </div>
                            )}
                            {(showingSearchResults ? isSearchingEvents : isLoadingEvents) ? (
                                <p className="p-10 text-center text-sm text-slate-500">Loading events...</p>
                            ) : visibleEvents.length === 0 ? (
                                <p className="p-10 text-center text-sm text-slate-500">{showingSearchResults ? "No events match your search." : "No events are scheduled for this month."}</p>
                            ) : (
                                <ManagementTable
                                    minWidth="min-w-[900px]"
                                    headers={
                                        <tr>
                                            <th className="w-12 px-4 py-3">
                                                <input aria-label="Select all visible events" type="checkbox" checked={allVisibleSelected} onChange={() => { setSelectionMode(true); setSelectedEventIds(allVisibleSelected ? [] : visibleIds); if (allVisibleSelected) setSelectionMode(false); }} className="h-4 w-4 rounded border-slate-300 accent-slate-900" />
                                            </th>
                                            <th className="px-4 py-3"><button onClick={() => toggleSort("name")} className="inline-flex items-center gap-1">Event <ArrowUpDown size={13} /></button></th>
                                            <th className="px-4 py-3"><button onClick={() => toggleSort("date")} className="inline-flex items-center gap-1">Date &amp; time (PHT) <ArrowUpDown size={13} /></button></th>
                                            <th className="px-4 py-3"><button onClick={() => toggleSort("location")} className="inline-flex items-center gap-1">Location <ArrowUpDown size={13} /></button></th>
                                            <th className="px-4 py-3">Actions</th>
                                        </tr>
                                    }
                                >
                                            {visibleEvents.map((event) => (
                                                <tr
                                                    key={event.id}
                                                    tabIndex={0}
                                                    aria-pressed={selectedEventIds.includes(event.id)}
                                                    onPointerDown={(pointerEvent) => startLongPress(pointerEvent, event.id)}
                                                    onPointerUp={clearLongPress}
                                                    onPointerLeave={clearLongPress}
                                                    onPointerCancel={clearLongPress}
                                                    onContextMenu={(contextEvent) => contextEvent.preventDefault()}
                                                    onClick={(clickEvent) => handleRowClick(clickEvent, event)}
                                                    onKeyDown={(keyEvent) => {
                                                        if (keyEvent.target === keyEvent.currentTarget && keyEvent.key === "Enter") {
                                                            if (selectionMode) toggleSelection(event.id);
                                                            else { setSelectedEvent(event); setShowViewCard(true); }
                                                        }
                                                    }}
                                                    className={`cursor-pointer align-middle transition-colors hover:bg-slate-50 focus:outline-none focus-visible:bg-slate-50 ${selectedEventIds.includes(event.id) ? "bg-slate-100" : ""}`}
                                                >
                                                    <td className="px-4 py-4">
                                                        <input aria-label={`Select ${event.eventName}`} type="checkbox" checked={selectedEventIds.includes(event.id)} onPointerDown={(pointerEvent) => pointerEvent.stopPropagation()} onClick={(clickEvent) => clickEvent.stopPropagation()} onChange={() => toggleSelection(event.id)} className="h-4 w-4 rounded border-slate-300 accent-slate-900" />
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
                                                        {isEventOngoing(event) && <span className="ml-2 inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">Ongoing</span>}
                                                        {event.endedAt && <span className="ml-2 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">Ended early</span>}
                                                    </td>
                                                    <td className="px-4 py-4 text-slate-700">{event.eventLocation}</td>
                                                    <td className="px-4 py-4">
                                                        <div className="flex gap-2">
                                                            <button onClick={(clickEvent) => { clickEvent.stopPropagation(); setSelectedEvent(event); setShowViewCard(true); }} className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-white">View</button>
                                                            <button onClick={(clickEvent) => { clickEvent.stopPropagation(); setSelectedEvent(event); setShowUpdateCard(true); }} disabled={isBusy} className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-white disabled:opacity-50">Edit</button>
                                                            <button onClick={(clickEvent) => { clickEvent.stopPropagation(); setSelectedEvent(event); setShowArchiveCard(true); }} disabled={isBusy} className="rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50">Archive</button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                </ManagementTable>
                            )}
                        </section>
                    )}
                </section>
            </main>

            {showLocations && <EventLocationsCard locations={locations} isLoading={isLoadingLocations} error={error} onClose={() => setShowLocations(false)} onDelete={(location) => { setShowLocations(false); setLocationToDelete(location); }} />}
            {locationToDelete && <LocationDeletionCard location={locationToDelete} isSubmitting={action === "delete-location"} error={error} onConfirm={() => void confirmLocationDelete()} onClose={() => { if (!isBusy) { setLocationToDelete(null); clearFeedback(); } }} />}
            {showBulkArchive && <ArchiveEventsCard count={selectedEventIds.length} isSubmitting={action === "archive"} error={error} onConfirm={() => void confirmBulkArchive()} onClose={() => { if (!isBusy) { setShowBulkArchive(false); clearFeedback(); } }} />}
            {showArchiveCard && selectedEvent && <ArchiveEventCard id={selectedEvent.id} eventName={selectedEvent.eventName} onArchived={() => { setShowArchiveCard(false); void refreshCurrentMonth(); }} setShowNotification={(show) => { if (show) setNotification({ title: "Archive successful", message: `${selectedEvent.eventName} was archived.` }); }} onSetNotif={() => undefined} onClose={() => setShowArchiveCard(false)} />}
            {showViewCard && selectedEvent && <ViewEventCard event={selectedEvent} onUpdate={() => { setShowViewCard(true); setShowUpdateCard(true); }} onClose={() => setShowViewCard(false)} />}
            {showUpdateCard && selectedEvent && <UpdateEventCard event={selectedEvent} isDisabled={!attendanceRecordsLoaded || eventsWithRecords.some((event) => event.id === selectedEvent.id) || eventsWithArchivedRecords.some((event) => event.id === selectedEvent.id)} onUpdated={(updatedEvent) => void updateNotification(updatedEvent)} setShowNotification={() => undefined} onSetNotif={() => undefined} onClose={() => setShowUpdateCard(false)} />}
            {notification && <NotificationCard title={notification.title} message={notification.message} onClose={() => setNotification(null)} />}
        </div>
    );
};
