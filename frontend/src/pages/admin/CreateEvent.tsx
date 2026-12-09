import { useEffect, useState } from "react";
import { useEventManagement } from "../../hooks/useEventManagement";
import { NotificationCard } from "../../components/cards/NotificationCard";
import { useNavigate } from "react-router-dom";
import { Input } from "../../components/Input/Input";
import type { CreateEventData, EventLocation } from "../../services/events";
import { getManilaDate, isFutureManilaSchedule, isValidEventDuration, isValidLateTime } from "../../utils/eventSchedule";
import { Navbar } from "../../components/Navbar";
import { ArrowLeft } from "lucide-react";
import { OfficerAssignmentPicker } from "../../components/OfficerAssignmentPicker";
import { TimeInput12Hour } from "../../components/Input/TimeInput12Hour";

const initialForm: CreateEventData = {
    eventName: "",
    eventDescription: "",
    eventDate: "",
    eventStartTime: "",
    eventEndTime: "",
    lateTime: "",
    eventLocation: "Penthouse",
    officerIds: [],
};

export const CreateEvent = () => {
    useEffect(() => {
        window.scrollTo({ top: 0, left: 0 });
    }, []);
    const navigate = useNavigate();
    const [eventData, setEventData] = useState<CreateEventData>(initialForm);
    const [locations, setLocations] = useState<EventLocation[]>([]);
    const [selectedLocation, setSelectedLocation] = useState("Penthouse");
    const [customLocation, setCustomLocation] = useState("");
    const [officerIds, setOfficerIds] = useState<string[]>([]);
    const [showNotification, setShowNotification] = useState(false);
    const [notificationMessage, setNotificationMessage] = useState({ title: "", message: "" });
    const {
        action,
        error,
        success,
        isLoadingLocations,
        loadLocations,
        create,
        setErrorMessage,
        clearFeedback,
    } = useEventManagement();

    useEffect(() => {
        void loadLocations().then(setLocations).catch(() => undefined);
    }, [loadLocations]);

    const isSubmitting = action === "create";
    const handleChange = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        setEventData((current) => ({ ...current, [event.target.name]: event.target.value }));
        clearFeedback();
    };

    const handleLocationChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
        const selection = event.target.value;
        setSelectedLocation(selection);
        setEventData((current) => ({
            ...current,
            eventLocation: selection === "Others" ? customLocation : selection,
        }));
        clearFeedback();
    };

    const handleCustomLocationChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        setCustomLocation(event.target.value);
        setEventData((current) => ({ ...current, eventLocation: event.target.value }));
        clearFeedback();
    };

    const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        clearFeedback();
        if (!eventData.eventName.trim() || !eventData.eventDate || !eventData.eventStartTime || !eventData.eventEndTime || !eventData.lateTime || !eventData.eventLocation.trim()) {
            setErrorMessage("Complete all required fields before creating the event.");
            return;
        }
        if (!isValidEventDuration(eventData.eventStartTime, eventData.eventEndTime)) {
            setErrorMessage("The event must last at least 1 hour, and its end time must be later than its start time.");
            return;
        }
        if (!isValidLateTime(eventData.eventStartTime, eventData.lateTime, eventData.eventEndTime)) {
            setErrorMessage("Late Time must be at or after the start time and before the end time.");
            return;
        }
        if (!isFutureManilaSchedule(eventData.eventDate, eventData.eventStartTime)) {
            setErrorMessage("The event date and start time must be in the future (Philippine time).");
            return;
        }

        try {
            const createdEvent = await create({
                ...eventData,
                eventName: eventData.eventName.trim(),
                eventLocation: eventData.eventLocation.trim(),
                officerIds,
            });
            setNotificationMessage({
                title: "Event created successfully",
                message: `${createdEvent.eventName} has been created.`,
            });
            setShowNotification(true);
            setEventData(initialForm);
            setSelectedLocation("Penthouse");
            setCustomLocation("");
            setOfficerIds([]);
            const refreshedLocations = await loadLocations();
            setLocations(refreshedLocations);
        } catch {
            // The event hook exposes the request error in the form.
        }
    };

    const descriptionClassName = "mt-1 w-full h-36 border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-slate-400 focus:border-slate-400";
    const availableLocations = locations.filter((location) => !location.isDefault);
    const selectedLocationExists = locations.some((location) => location.name === selectedLocation);

    return (
        <div className="min-h-screen bg-slate-100 flex flex-col">
            <Navbar dashPath="/admin-dashboard" profilePath="/admin-profile" />
            <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
                <button onClick={() => navigate("/manage-events")} className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950">
                    <ArrowLeft size={17} /> Event Management
                </button>
                <form className="mt-4 flex min-w-0 flex-col gap-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8" onSubmit={(event) => void handleSubmit(event)}>
                    <div>
                        <h2 className="text-xl font-semibold text-slate-950">Event details</h2>
                        <p className="mt-1 text-sm text-slate-600">Schedule an event using Philippine time.</p>
                    </div>
                    {(error || success) && (
                        <p role={error ? "alert" : "status"} className={`rounded-lg border px-4 py-3 text-sm ${error ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>
                            {error || success}
                        </p>
                    )}
                    <div className="grid min-w-0 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        <Input label="Event Name" type="text" id="eventName" placeholder="Event name" name="eventName" value={eventData.eventName} onChange={handleChange} />
                        <div>
                            <label htmlFor="eventLocation" className="block text-sm font-medium text-slate-800">Event Location</label>
                            <select id="eventLocation" value={selectedLocation} onChange={handleLocationChange} required className="mt-1 h-11 w-full rounded-md border border-gray-300 bg-white px-3 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-400">
                                {locations.filter((location) => location.isDefault).map((location) => <option key={location.name} value={location.name}>{location.name}</option>)}
                                {availableLocations.map((location) => <option key={location.id} value={location.name}>{location.name}</option>)}
                                {!selectedLocationExists && selectedLocation !== "Others" && <option value={selectedLocation}>{selectedLocation}</option>}
                                <option value="Others">Others</option>
                            </select>
                            {selectedLocation === "Others" && (
                                <input aria-label="Custom event location" type="text" maxLength={255} required value={customLocation} onChange={handleCustomLocationChange} placeholder="Enter a new location" className="mt-2 h-11 w-full rounded-md border border-gray-300 px-3 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-400" />
                            )}
                            {isLoadingLocations && <p className="mt-1 text-xs text-slate-500">Loading saved locations...</p>}
                        </div>
                        <div className="min-w-0">
                            <label htmlFor="eventDate" className="block text-sm font-medium text-slate-800">Event Date</label>
                            <input id="eventDate" name="eventDate" type="date" min={getManilaDate()} required value={eventData.eventDate} onChange={handleChange} className="mt-1 h-11 w-full rounded-md border border-gray-300 px-3 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-400" />
                        </div>
                        <div className="grid min-w-0 gap-4 sm:col-span-2 sm:grid-cols-2 lg:col-span-3 xl:grid-cols-4">
                            <TimeInput12Hour id="eventStartTime" label="Start Time" value={eventData.eventStartTime} onChange={(value) => setEventData((current) => ({ ...current, eventStartTime: value }))} />
                            <TimeInput12Hour id="eventEndTime" label="End Time" value={eventData.eventEndTime} onChange={(value) => setEventData((current) => ({ ...current, eventEndTime: value }))} />
                            <TimeInput12Hour id="lateTime" label="Late Time" value={eventData.lateTime} onChange={(value) => setEventData((current) => ({ ...current, lateTime: value }))} />
                            <div className="self-center text-xs leading-5 text-slate-500 sm:col-span-2 xl:col-span-1">
                                <p>Events must last at least 1 hour and end on the same day.</p>
                                <p>Late Time marks attendance as Late automatically.</p>
                            </div>
                        </div>
                    </div>
                    <Input label="Event Description" type="textarea" id="eventDescription" placeholder="Event description (optional)" name="eventDescription" value={eventData.eventDescription} onChange={handleChange} isRequired={false} className={descriptionClassName} />
                    <OfficerAssignmentPicker
                        selectedIds={officerIds}
                        onChange={setOfficerIds}
                        eventDate={eventData.eventDate}
                        eventStartTime={eventData.eventStartTime}
                        eventEndTime={eventData.eventEndTime}
                    />
                    <div className="flex justify-end pt-2">
                        <button type="submit" disabled={isSubmitting} className="w-full rounded-lg bg-blue-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-400 sm:w-auto">
                            {isSubmitting ? "Creating..." : "Create Event"}
                        </button>
                    </div>
                </form>
            </main>
            {showNotification && <NotificationCard title={notificationMessage.title} message={notificationMessage.message} onClose={() => setShowNotification(false)} />}
        </div>
    );
};
