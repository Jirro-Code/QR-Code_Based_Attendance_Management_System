import { useEffect, useState } from "react";
import { useEventManagement } from "../../../hooks/useEventManagement";
import { Input } from "../../Input/Input";
import { getEventById, type Event, type EventLocation, type EventSpecification } from "../../../services/events";
import { CancelButton } from "../../Button";
import { getManilaDate, isEventOngoing, isFutureManilaSchedule, isValidEventDuration, isValidLateTime } from "../../../utils/eventSchedule";
import { OfficerAssignmentPicker } from "../../OfficerAssignmentPicker";
import { getEventOfficerAssignments } from "../../../services/officers";
import { TimeInput12Hour } from "../../Input/TimeInput12Hour";
import { StrandSelector, institutionSpecification } from "../StrandSelectionCard";

type UpdateEventCardProps = {
    event: Partial<Event>;
    isDisabled: boolean;
    onUpdated: (updatedEvent: Event) => void;
    setShowNotification: React.Dispatch<React.SetStateAction<boolean>>;
    onSetNotif: React.Dispatch<React.SetStateAction<{ title: string; message: string }>>;
    onClose: () => void;
};

export const UpdateEventCard = ({ event, isDisabled, onUpdated, setShowNotification, onSetNotif, onClose }: UpdateEventCardProps) => {
    const [formData, setFormData] = useState<Partial<Event>>(() => ({ ...event }));
    const [locations, setLocations] = useState<EventLocation[]>([]);
    const [selectedLocation, setSelectedLocation] = useState(event.eventLocation ?? "Penthouse");
    const [customLocation, setCustomLocation] = useState("");
    const [confirmEndEarly, setConfirmEndEarly] = useState(false);
    const [officerIds, setOfficerIds] = useState<string[]>([]);
    const [assignedOfficers, setAssignedOfficers] = useState<Pick<import("../../../services/officers").AttendanceOfficer, "id" | "username" | "employeeId">[]>([]);
    const [assignmentsLoaded, setAssignmentsLoaded] = useState(false);
    const [assignmentError, setAssignmentError] = useState("");
    const [specification, setSpecification] = useState<EventSpecification | null>(null);
    const [specificationError, setSpecificationError] = useState("");
    const { action, error, loadLocations, update, endEarly, setErrorMessage, clearFeedback } = useEventManagement();

    useEffect(() => {
        void loadLocations().then(setLocations).catch(() => undefined);
    }, [loadLocations]);

    useEffect(() => {
        if (!event.id) return;
        let current = true;
        getEventById(event.id)
            .then((data: { event: Event }) => {
                if (!current) return;
                if (data.event.specification === undefined) {
                    setSpecificationError("Unable to load the event strands.");
                    return;
                }
                setSpecification(data.event.specification ?? institutionSpecification);
            })
            .catch((cause: unknown) => {
                if (current) setSpecificationError(cause instanceof Error ? cause.message : "Unable to load the event strands.");
            });
        return () => { current = false; };
    }, [event.id]);

    useEffect(() => {
        if (!event.id) return;
        let current = true;
        getEventOfficerAssignments(event.id)
            .then(({ assignments }) => {
                if (!current) return;
                setOfficerIds(assignments.map(({ id }) => id));
                setAssignedOfficers(assignments.map(({ id, username, employeeId }) => ({ id, username, employeeId })));
                setAssignmentsLoaded(true);
            })
            .catch((cause: unknown) => {
                if (current) setAssignmentError(cause instanceof Error ? cause.message : "Unable to load event officer assignments.");
            });
        return () => { current = false; };
    }, [event.id]);

    const isSubmitting = action === "update";
    const isEndingEarly = action === "end-early";
    const isBusy = action !== null;
    const ongoing = isEventOngoing(event);
    const canEditSchedule = !isDisabled && !ongoing;
    const canEditEndTime = !isDisabled || ongoing;
    const handleFormChange = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        setFormData((current) => ({ ...current, [event.target.name]: event.target.value }));
        clearFeedback();
    };

    const handleLocationChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
        const selection = event.target.value;
        setSelectedLocation(selection);
        setFormData((current) => ({
            ...current,
            eventLocation: selection === "Others" ? customLocation : selection,
        }));
        clearFeedback();
    };

    const handleCustomLocationChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        setCustomLocation(event.target.value);
        setFormData((current) => ({ ...current, eventLocation: event.target.value }));
        clearFeedback();
    };

    const handleSubmit = async (submitEvent: React.FormEvent<HTMLFormElement>) => {
        submitEvent.preventDefault();
        clearFeedback();
        if (isSubmitting || !event.id) return;
        if (!assignmentsLoaded) {
            setErrorMessage(assignmentError || "Event officer assignments are still loading.");
            return;
        }
        if (!formData.eventName?.trim()) {
            setErrorMessage("Event name is required.");
            return;
        }

        const dateChanged = formData.eventDate !== event.eventDate;
        const startTimeChanged = (formData.eventStartTime?.slice(0, 5) ?? "") !== (event.eventStartTime?.slice(0, 5) ?? "");
        const endTimeChanged = (formData.eventEndTime?.slice(0, 5) ?? "") !== (event.eventEndTime?.slice(0, 5) ?? "");
        const locationChanged = formData.eventLocation !== event.eventLocation;
        const scheduleChanged = dateChanged || startTimeChanged || endTimeChanged || locationChanged;
        if (ongoing && (dateChanged || startTimeChanged || locationChanged)) {
            setErrorMessage("While an event is ongoing, only its end time can be extended.");
            return;
        }
        if (scheduleChanged && !ongoing && !canEditSchedule) {
            setErrorMessage("This event schedule cannot be changed while it is locked by attendance records.");
            return;
        }
        if (scheduleChanged && (!formData.eventDate || !formData.eventStartTime || !formData.eventLocation?.trim())) {
            setErrorMessage("Date, start time, end time, and location are required when changing an event schedule.");
            return;
        }
        if (scheduleChanged && !formData.eventEndTime) {
            setErrorMessage("An event end time is required.");
            return;
        }
        if (scheduleChanged && !isValidEventDuration(formData.eventStartTime!, formData.eventEndTime!)) {
            setErrorMessage("The event must last at least 1 hour, and its end time must be later than its start time.");
            return;
        }
        const lateTime = formData.lateTime ?? formData.eventStartTime;
        if ((scheduleChanged || lateTime !== event.lateTime) && formData.eventStartTime && lateTime && formData.eventEndTime
            && !isValidLateTime(formData.eventStartTime, lateTime, formData.eventEndTime)) {
            setErrorMessage("Late Time must be at or after the start time and before the end time.");
            return;
        }
        if (ongoing && endTimeChanged && event.eventEndTime
            && formData.eventEndTime && formData.eventEndTime.slice(0, 5) <= event.eventEndTime.slice(0, 5)) {
            setErrorMessage("An ongoing event's end time can only be extended.");
            return;
        }
        if (scheduleChanged && !ongoing && !isFutureManilaSchedule(formData.eventDate!, formData.eventStartTime!)) {
            setErrorMessage("The event date and start time must be in the future (Philippine time).");
            return;
        }

        try {
            const updateData: Partial<Event> & Pick<Event, "id"> = {
                id: event.id,
                eventName: formData.eventName.trim(),
                eventDescription: formData.eventDescription ?? "",
                officerIds,
                ...(specification ? { specification } : {}),
                ...(canEditSchedule && scheduleChanged ? {
                    eventDate: formData.eventDate,
                    eventStartTime: formData.eventStartTime,
                    eventEndTime: formData.eventEndTime,
                    eventLocation: formData.eventLocation?.trim(),
                } : {}),
                ...(canEditEndTime && endTimeChanged ? { eventEndTime: formData.eventEndTime } : {}),
                ...(lateTime !== event.lateTime ? { lateTime } : {}),
            };
            const updatedEvent = await update(updateData);
            onUpdated(updatedEvent);
            onSetNotif({ title: "Update Successful", message: `${updatedEvent.eventName} was updated successfully.` });
            setShowNotification(true);
        } catch {
            // The event hook exposes the request error in the card.
        }
    };

    const handleEndEarly = async () => {
        if (!event.id || isBusy) return;
        try {
            const endedEvent = await endEarly(event.id);
            onUpdated(endedEvent);
            onSetNotif({ title: "Event ended early", message: `${endedEvent.eventName} was ended early.` });
            setShowNotification(true);
        } catch {
            // The event hook exposes the request error in the card.
        }
    };

    const color = event.isArchived ? "gray-500" : "blue-900";
    const descriptionClassName = "mt-1 flex-1 w-full h-40 border border-gray-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-slate-400 focus:border-slate-400";
    const selectedLocationExists = locations.some((location) => location.name === selectedLocation);

    return (
        <div onClick={onClose} className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/40 p-4">
            <div onClick={(clickEvent) => clickEvent.stopPropagation()} className={`flex w-full max-w-5xl items-center justify-between rounded-t-lg bg-${color} px-6 py-5`}>
                <h1 className="w-80 overflow-hidden text-ellipsis text-xl font-bold text-white">{event.eventName}</h1>
                <CancelButton onClose={onClose} color="white" />
            </div>
            <div onClick={(clickEvent) => clickEvent.stopPropagation()} className="relative flex max-h-[90vh] w-full max-w-5xl flex-col gap-3 overflow-y-auto rounded-b-lg bg-white p-5 shadow-lg sm:p-6">
                {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
                {assignmentError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{assignmentError}</p>}
                {specificationError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{specificationError}</p>}
                <form id="updateForm" onSubmit={(submitEvent) => void handleSubmit(submitEvent)} className="flex flex-col gap-4">
                    <div className="flex flex-col sm:flex-row gap-4 w-full">
                        <div className="flex flex-col gap-3 w-full">
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Input label="Event Name" type="text" id="eventName" placeholder="Event name" name="eventName" value={formData.eventName ?? ""} onChange={handleFormChange} />
                                <div>
                                    <label htmlFor="eventLocation" className="block text-sm font-medium text-slate-800">Event Location</label>
                                    <select id="eventLocation" disabled={!canEditSchedule} value={selectedLocation} onChange={handleLocationChange} className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2.5 text-sm disabled:bg-slate-100">
                                        {locations.filter((location) => location.isDefault).map((location) => <option key={location.name} value={location.name}>{location.name}</option>)}
                                        {locations.filter((location) => !location.isDefault).map((location) => <option key={location.id} value={location.name}>{location.name}</option>)}
                                        {!selectedLocationExists && selectedLocation !== "Others" && <option value={selectedLocation}>{selectedLocation}</option>}
                                        <option value="Others">Others</option>
                                    </select>
                                    {selectedLocation === "Others" && (
                                        <input aria-label="Custom event location" disabled={!canEditSchedule} type="text" maxLength={255} required value={customLocation} onChange={handleCustomLocationChange} placeholder="Enter a new location" className="mt-2 w-full rounded-md border border-gray-300 px-3 py-2.5 text-sm disabled:bg-slate-100" />
                                    )}
                                </div>
                                {(canEditSchedule || ongoing) && (
                                    <>
                                        <div>
                                            <label htmlFor="eventDate" className="block text-sm font-medium text-slate-800">Event Date</label>
                                            <input id="eventDate" name="eventDate" type="date" disabled={!canEditSchedule} min={event.eventDate && event.eventDate < getManilaDate() ? event.eventDate : getManilaDate()} value={formData.eventDate ?? ""} onChange={handleFormChange} className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2.5 text-sm disabled:bg-slate-100" />
                                        </div>
                                        <TimeInput12Hour id="eventStartTime" label="Start Time" disabled={!canEditSchedule} value={formData.eventStartTime?.slice(0, 5) ?? ""} onChange={(value) => setFormData((current) => ({ ...current, eventStartTime: value }))} />
                                    </>
                                )}
                                {canEditEndTime && (
                                    <div>
                                        <TimeInput12Hour id="eventEndTime" label="End Time" value={formData.eventEndTime?.slice(0, 5) ?? ""} onChange={(value) => setFormData((current) => ({ ...current, eventEndTime: value }))} />
                                        {ongoing && <p className="mt-1 text-xs text-slate-500">Choose a later end time to extend this event.</p>}
                                    </div>
                                )}
                                {canEditEndTime && (
                                    <TimeInput12Hour id="lateTime" label="Late Time" value={formData.lateTime?.slice(0, 5) ?? formData.eventStartTime?.slice(0, 5) ?? ""} onChange={(value) => setFormData((current) => ({ ...current, lateTime: value }))} />
                                )}
                            </div>
                            <Input label="Event Description" type="textarea" id="eventDescription" placeholder="Event description (optional)" name="eventDescription" value={formData.eventDescription ?? ""} onChange={handleFormChange} isRequired={false} className={descriptionClassName} />
                        </div>
                        <div className="flex flex-col gap-3 w-full">
                            <StrandSelector value={specification} onChange={setSpecification} disabled={Boolean(event.isArchived)} />
                            <OfficerAssignmentPicker
                                selectedIds={officerIds}
                                onChange={setOfficerIds}
                                disabled={Boolean(event.isArchived)}
                                eventId={event.id}
                                eventDate={formData.eventDate ?? ""}
                                eventStartTime={formData.eventStartTime?.slice(0, 5) ?? ""}
                                eventEndTime={formData.eventEndTime?.slice(0, 5) ?? ""}
                                selectedOfficers={assignedOfficers}
                            />
                        </div>    
                    </div>
                    <div className="flex justify-between gap-3 pt-2">
                        <button type="button" onClick={onClose} disabled={isBusy} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
                        <button type="submit" disabled={isBusy || !assignmentsLoaded} className="rounded-lg bg-blue-900 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-400">
                            {isSubmitting ? "Saving..." : assignmentsLoaded ? "Save Changes" : "Loading assignments..."}
                        </button>
                    </div>
                </form>
                {ongoing && !confirmEndEarly && (
                    <button type="button" onClick={() => setConfirmEndEarly(true)} disabled={isBusy} className="self-start rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">
                        End event early
                    </button>
                )}
                {ongoing && confirmEndEarly && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-4">
                        <p className="text-sm text-red-900">End this event now? This will stop treating its remaining scheduled time as reserved at this location.</p>
                        <div className="mt-3 flex justify-end gap-2">
                            <button type="button" onClick={() => setConfirmEndEarly(false)} disabled={isBusy} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">Cancel</button>
                            <button type="button" onClick={() => void handleEndEarly()} disabled={isBusy} className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50">
                                {isEndingEarly ? "Ending..." : "Confirm end"}
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
