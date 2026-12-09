import { useCallback, useState } from "react";
import {
    archiveEvents,
    createEvent,
    deleteEventLocation,
    endEventEarly,
    getEventLocations,
    getEventMonths,
    getEventsForMonth,
    searchActiveEvents as searchActiveEventsRequest,
    updateEvent,
    type CreateEventData,
    type Event,
    type EventLocation,
    type EventMonth,
} from "../services/events";
import { ApiError } from "../services/error";

type EventAction = "create" | "update" | "end-early" | "archive" | "delete-location" | null;

const getValidationMessage = (details: unknown) => {
    if (!Array.isArray(details)) return "";
    return details
        .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
        .map((item) => [item.field, item.message].filter((part): part is string => typeof part === "string").join(": "))
        .filter(Boolean)
        .join(" ");
};

export const useEventManagement = () => {
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [action, setAction] = useState<EventAction>(null);
    const [isLoadingMonths, setIsLoadingMonths] = useState(false);
    const [isLoadingEvents, setIsLoadingEvents] = useState(false);
    const [isSearchingEvents, setIsSearchingEvents] = useState(false);
    const [isLoadingLocations, setIsLoadingLocations] = useState(false);

    const request = useCallback(async <T,>(operation: () => Promise<T>, fallback: string): Promise<T> => {
        setError("");
        setSuccess("");
        try {
            return await operation();
        } catch (cause) {
            const validationMessage = cause instanceof ApiError ? getValidationMessage(cause.details.details) : "";
            const message = cause instanceof ApiError
                ? validationMessage || cause.message
                : cause instanceof Error ? cause.message : fallback;
            setError(message || fallback);
            if (!(cause instanceof ApiError)) console.error(fallback, cause);
            throw cause;
        }
    }, []);

    const loadMonths = useCallback(async (): Promise<EventMonth[]> => {
        setIsLoadingMonths(true);
        try {
            const response = await request(getEventMonths, "Failed to fetch available event months.");
            return response.months;
        } finally {
            setIsLoadingMonths(false);
        }
    }, [request]);

    const loadMonth = useCallback(async (year: number, month: number): Promise<Event[]> => {
        setIsLoadingEvents(true);
        try {
            const response = await request(() => getEventsForMonth(year, month), "Failed to fetch events for this month.");
            return response.events;
        } finally {
            setIsLoadingEvents(false);
        }
    }, [request]);

    const searchEvents = useCallback(async (query: string): Promise<Event[]> => {
        setIsSearchingEvents(true);
        try {
            const response = await request(() => searchActiveEventsRequest(query), "Failed to search active events.");
            return response.events;
        } finally {
            setIsSearchingEvents(false);
        }
    }, [request]);

    const loadLocations = useCallback(async (): Promise<EventLocation[]> => {
        setIsLoadingLocations(true);
        try {
            const response = await request(getEventLocations, "Failed to fetch event locations.");
            return response.locations;
        } finally {
            setIsLoadingLocations(false);
        }
    }, [request]);

    const create = useCallback(async (data: CreateEventData): Promise<Event> => {
        setAction("create");
        try {
            const result = await request(async () => {
                const response = await createEvent(data);
                return response.event as Event;
            }, "Failed to create event.");
            setSuccess("Event created successfully.");
            return result;
        } finally {
            setAction(null);
        }
    }, [request]);

    const update = useCallback(async (data: Partial<Event> & Pick<Event, "id">): Promise<Event> => {
        setAction("update");
        try {
            const result = await request(async () => {
                const response = await updateEvent(data.id, data);
                return response.event as Event;
            }, "Failed to update event.");
            setSuccess("Event updated successfully.");
            return result;
        } finally {
            setAction(null);
        }
    }, [request]);

    const endEarly = useCallback(async (id: string): Promise<Event> => {
        setAction("end-early");
        try {
            const result = await request(async () => {
                const response = await endEventEarly(id);
                return response.event;
            }, "Failed to end event early.");
            setSuccess("Event ended early.");
            return result;
        } finally {
            setAction(null);
        }
    }, [request]);

    const archiveSelected = useCallback(async (ids: string[]) => {
        setAction("archive");
        try {
            const result = await request(() => archiveEvents(ids), "Failed to archive selected events.");
            setSuccess(`${result.archivedCount} event${result.archivedCount === 1 ? "" : "s"} archived successfully.`);
            return result;
        } finally {
            setAction(null);
        }
    }, [request]);

    const removeLocation = useCallback(async (id: string) => {
        setAction("delete-location");
        try {
            const result = await request(() => deleteEventLocation(id), "Failed to delete event location.");
            setSuccess("Event location removed from the available locations.");
            return result;
        } finally {
            setAction(null);
        }
    }, [request]);

    return {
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
        create,
        update,
        endEarly,
        archiveSelected,
        removeLocation,
        setErrorMessage: setError,
        clearError: () => setError(""),
        clearFeedback: () => {
            setError("");
            setSuccess("");
        },
    };
};
