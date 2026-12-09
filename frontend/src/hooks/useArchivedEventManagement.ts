import { useCallback, useState } from "react";
import { ApiError } from "../services/error";
import { getArchivedEventMonths, getArchivedEventsForMonth, searchArchivedEvents as searchArchivedEventsRequest, unarchiveEvents, type Event, type EventMonth } from "../services/events";

type ArchivedEventAction = "restore" | null;

export const useArchivedEventManagement = () => {
    const [error, setError] = useState("");
    const [action, setAction] = useState<ArchivedEventAction>(null);
    const [isLoadingMonths, setIsLoadingMonths] = useState(false);
    const [isLoadingEvents, setIsLoadingEvents] = useState(false);
    const [isSearchingEvents, setIsSearchingEvents] = useState(false);

    const request = useCallback(async <T,>(load: () => Promise<T>, fallback: string) => {
        setError("");
        try {
            return await load();
        } catch (cause) {
            const message = cause instanceof ApiError
                ? cause.message
                : cause instanceof Error ? cause.message : fallback;
            setError(message || fallback);
            if (!(cause instanceof ApiError)) console.error(fallback, cause);
            throw cause;
        }
    }, []);

    const loadMonths = useCallback(async (): Promise<EventMonth[]> => {
        setIsLoadingMonths(true);
        try {
            const response = await request(getArchivedEventMonths, "Failed to fetch archived event months.");
            return response.months;
        } finally {
            setIsLoadingMonths(false);
        }
    }, [request]);

    const loadMonth = useCallback(async (year: number, month: number): Promise<Event[]> => {
        setIsLoadingEvents(true);
        try {
            const response = await request(() => getArchivedEventsForMonth(year, month), "Failed to fetch archived events.");
            return response.events;
        } finally {
            setIsLoadingEvents(false);
        }
    }, [request]);

    const searchEvents = useCallback(async (query: string): Promise<Event[]> => {
        setIsSearchingEvents(true);
        try {
            const response = await request(() => searchArchivedEventsRequest(query), "Failed to search archived events.");
            return response.events;
        } finally {
            setIsSearchingEvents(false);
        }
    }, [request]);

    const restoreSelected = useCallback(async (ids: string[]) => {
        setAction("restore");
        try {
            return await request(() => unarchiveEvents(ids), "Failed to restore selected events.");
        } finally {
            setAction(null);
        }
    }, [request]);

    return { error, action, isLoadingMonths, isLoadingEvents, isSearchingEvents, loadMonths, loadMonth, searchEvents, restoreSelected, clearError: () => setError("") };
};
