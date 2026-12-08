import { useCallback, useState } from "react";
import { ApiError } from "../services/error";
import { getArchivedEventMonths, getArchivedEventsForMonth, type Event, type EventMonth } from "../services/events";

export const useArchivedEventManagement = () => {
    const [error, setError] = useState("");
    const [isLoadingMonths, setIsLoadingMonths] = useState(false);
    const [isLoadingEvents, setIsLoadingEvents] = useState(false);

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

    return { error, isLoadingMonths, isLoadingEvents, loadMonths, loadMonth, clearError: () => setError("") };
};
