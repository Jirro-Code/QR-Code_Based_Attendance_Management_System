import { apiFetch } from "./http";

export interface EventSpecification {
    institution: boolean;
    ict: boolean;
    hrcto: boolean;
    gas: boolean;
    humss: boolean;
    abm: boolean;
    stem: boolean;
    aad: boolean;
}

export interface Event {
    eventName: string;
    eventDescription: string | null;
    eventDate: string;
    eventStartTime: string | null;
    eventEndTime: string | null;
    lateTime: string | null;
    endedAt: string | null;
    eventLocation: string;
    creator: string;
    id: string;
    isArchived: boolean;
    createdAt: string;
    updatedAt: string;
    officerIds?: string[];
    attendanceCount?: number;
    specification?: EventSpecification | null;
}
export interface CreateEventData {
    eventName: string;
    eventDescription: string;
    eventDate: string;
    eventStartTime: string;
    eventEndTime: string;
    lateTime: string;
    eventLocation: string;
    officerIds?: string[];
    specification?: EventSpecification;
}

export type UpdateEventData = Partial<Event> & { officerIds?: string[] };
export interface EventMonth {
    year: number;
    month: number;
    eventCount: number;
}

export interface EventLocation {
    id: string | null;
    name: string;
    isDefault: boolean;
}

export const createEvent = async (eventData: CreateEventData) => {
    const response = await apiFetch("/events/create", {
        method: "POST",
        credentials: "include",
        body: JSON.stringify(eventData),
        headers: {
            "Content-Type": "application/json"
        }
    });
    return response.json();
}

export const getStudentEvents = async (studentId: string) => {
    const response = await apiFetch(`/events/student/${studentId}`, {
        method: "GET",
        credentials: "include",
    });
    return response.json() as Promise<{ events: Event[] }>;
}

export const getAllEvents = async () => {
    const response = await apiFetch("/events/all", {
        method: "GET",
        credentials: "include"
    });
    return response.json();
}

export const getEventMonths = async () => {
    const response = await apiFetch("/events/months");
    return response.json() as Promise<{ months: EventMonth[] }>;
}

export const getEventsForMonth = async (year: number, month: number) => {
    const params = new URLSearchParams({ year: String(year), month: String(month) });
    const response = await apiFetch(`/events/month?${params.toString()}`);
    return response.json() as Promise<{ events: Event[] }>;
}

export const getArchivedEventMonths = async () => {
    const response = await apiFetch("/events/archived/months");
    return response.json() as Promise<{ months: EventMonth[] }>;
}

export const getArchivedEventsForMonth = async (year: number, month: number) => {
    const params = new URLSearchParams({ year: String(year), month: String(month) });
    const response = await apiFetch(`/events/archived/month?${params.toString()}`);
    return response.json() as Promise<{ events: Event[] }>;
}

export const searchArchivedEvents = async (query: string) => {
    const response = await apiFetch(`/events/archived/search?search=${encodeURIComponent(query)}`, {
        method: "GET",
        credentials: "include",
    });
    return response.json() as Promise<{ events: Event[] }>;
}

export const searchActiveEvents = async (query: string) => {
    const response = await apiFetch(`/events/active/search?search=${encodeURIComponent(query)}`, {
        method: "GET",
        credentials: "include",
    });
    return response.json() as Promise<{ events: Event[] }>;
}

export const getEventLocations = async () => {
    const response = await apiFetch("/events/locations");
    return response.json() as Promise<{ locations: EventLocation[] }>;
}

export const deleteEventLocation = async (id: string) => {
    const response = await apiFetch(`/events/locations/${id}`, { method: "DELETE" });
    return response.json() as Promise<{ message: string; location: { id: string; name: string } }>;
}

export const archiveEvents = async (ids: string[]) => {
    const response = await apiFetch("/events/archive-bulk", {
        method: "PATCH",
        body: JSON.stringify({ ids }),
    });
    return response.json() as Promise<{ message: string; archivedCount: number }>;
}

export const unarchiveEvents = async (ids: string[]) => {
    const response = await apiFetch("/events/unarchive-bulk", {
        method: "PATCH",
        body: JSON.stringify({ ids }),
    });
    return response.json() as Promise<{ message: string; restoredCount: number }>;
}

export const getEventById = async (eventId: string) => {
    const response = await apiFetch(`/events/eventId/${eventId}`, {
        method: "GET",
        credentials: "include"
    });
    return response.json();
}

export const searchEvents = async (query: string) => {
    const response = await apiFetch(`/events/search?search=${encodeURIComponent(query)}`, {
        method: "GET",
        credentials: "include"
    });
    return response.json();
}

export const updateEvent = async (id: string, eventData: UpdateEventData) => {
    const response = await apiFetch(`/events/update/${id}`, {
        method: "PUT",
        body: JSON.stringify(eventData),
        headers: {
            "Content-Type": "application/json"
        },
        credentials: "include"
    });
    return response.json();
}

export const endEventEarly = async (id: string) => {
    const response = await apiFetch(`/events/end-early/${id}`, {
        method: "PATCH",
        credentials: "include",
    });
    return response.json() as Promise<{ message: string; event: Event }>;
}

export const archiveEvent = async (id: string) => {
    const response = await apiFetch(`/events/archive/${id}`, {
        method: "PATCH",
        credentials: "include"
    });
    return response.json().catch(() => null);
}

export const unarchiveEvent = async (id: string) => {
    const response = await apiFetch(`/events/unarchive/${id}`, {
        method: "PATCH",
        credentials: "include"
    });
    return response.json().catch(() => null);
}