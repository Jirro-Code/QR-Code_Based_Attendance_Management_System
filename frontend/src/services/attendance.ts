import { apiFetch } from  "./http";

export interface Attendance {
    id: string;
    eventId: string;
    userId: string;
    isLate: boolean;
    section: string | null;
    strand: string | null;
    attendedAt: string;
    isArchived: boolean;
    isArchivedByStudent: boolean;
    isArchivedByEvent: boolean;
    username?: string;
    studentId?: string | null;
    studentLRN?: string | null;
}

export interface AttendanceMonth {
    year: number;
    month: number;
    eventCount: number;
    attendanceCount: number;
}

export interface AttendanceEvent {
    id: string;
    eventName: string;
    eventDescription: string | null;
    eventDate: string;
    eventStartTime: string | null;
    eventEndTime: string | null;
    lateTime: string | null;
    endedAt: string | null;
    eventLocation: string;
    isArchived: boolean;
    attendanceCount: number;
}

const appendAttendanceFilters = (params: URLSearchParams, strands: string[], strandSections: string[]) => {
    for (const strand of strands) params.append("strand", strand);
    for (const pair of strandSections) params.append("strandSection", pair);
};

export const checkAttendance = async (eventId: string, userId: string) => {
    const response = await apiFetch(`/attendance/checkAttendance/${eventId}/${userId}`, {
        method: "GET",
        credentials: "include",
    });
    return response.json();
};

export const markStudentPresent = async (uuid: string, eventId: string) => {
    const response = await apiFetch(`/attendance/mark`, {
        method: "POST",
        credentials: "include",
        body: JSON.stringify({ 
            eventId,
            userId: uuid,
        }),
    });
    return response.json();
};

export const getAllAttendanceByStudentId = async (userId: string) => {
    const response = await apiFetch(`/attendance/userId/${userId}`, {
        method: "GET",
        credentials: "include",
    });
    return response.json();
}

export const getAllEventWithAttendance = async () => {
    const response = await apiFetch(`/attendance/allEvents`, {
        method: "GET",
        credentials: "include",
    });
    return response.json();
}

export const getAttendanceMonths = async (strands: string[] = [], strandSections: string[] = []) => {
    const params = new URLSearchParams();
    appendAttendanceFilters(params, strands, strandSections);
    const response = await apiFetch(`/attendance/months?${params}`);
    return response.json() as Promise<{ months: AttendanceMonth[] }>;
}

export const getAttendanceEventsForMonth = async (year: number, month: number, strands: string[] = [], strandSections: string[] = []) => {
    const params = new URLSearchParams({ year: String(year), month: String(month) });
    appendAttendanceFilters(params, strands, strandSections);
    const response = await apiFetch(`/attendance/month?${params}`);
    return response.json() as Promise<{ events: AttendanceEvent[] }>;
}

export const getAllArchivedEventWithAttendance = async () => {
    const response = await apiFetch(`/attendance/allArchivedEvents`, {
        method: "GET",
        credentials: "include",
    });
    return response.json();
}

export const getAttendanceByEventId = async (eventId: string) => {
    const response = await apiFetch(`/attendance/eventId/${eventId}`, {
        method: "GET",
        credentials: "include",
    });
    return response.json();
}

export const getEventWithAttendanceByStrandAndSection = async ( strand: string | null, section: string | null, archived: boolean) => {
    const params = new URLSearchParams();
    if (strand) params.append("strand", strand);
    if (section) params.append("section", section);
    params.append("archived", String(archived));
    
    const response = await apiFetch(`/attendance/filter?${params.toString()}`, {
        method: "GET",
        credentials: "include",
    });
    return response.json();
};

export const getEventsByStrandsAndSections = async (strands: string[], strandSections: string[], archived = false) => {
    const params = new URLSearchParams({ archived: String(archived) });
    appendAttendanceFilters(params, strands, strandSections);
    const response = await apiFetch(`/attendance/filter?${params}`);
    return response.json() as Promise<{ events: AttendanceEvent[] }>;
};

export const updateAttendance = async (attendanceId: string, isLate: boolean) => {
    const response = await apiFetch(`/attendance/update/${attendanceId}`, {
        method: "PUT",
        credentials: "include",
        body: JSON.stringify({ isLate }),
    });
    return response.json();
}

export const unarchiveAttendance = async (attendanceId: string) => {
    const response = await apiFetch(`/attendance/unarchive/${attendanceId}`, {
        method: "PATCH",
        credentials: "include",
    });
    return response.json();
}

export const archiveAttendance = async (attendanceId: string) => {
    const response = await apiFetch(`/attendance/archive/${attendanceId}`, {
        method: "PATCH",
        credentials: "include",
    });
    return response.json();
}

export const archiveAttendancesBulk = async (ids: string[]) => {
    const response = await apiFetch("/attendance/archive-bulk", {
        method: "PATCH",
        body: JSON.stringify({ ids }),
    });
    return response.json() as Promise<{ archivedCount: number }>;
}

export const updateAttendancesBulk = async (ids: string[], isLate: boolean) => {
    const response = await apiFetch("/attendance/update-bulk", {
        method: "PUT",
        body: JSON.stringify({ ids, isLate }),
    });
    return response.json() as Promise<{ updatedCount: number }>;
}