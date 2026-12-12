import { apiFetch } from "./http";

export interface AttendanceOfficer {
    id: string;
    username: string;
    firstName: string;
    middleName?: string;
    lastName: string;
    email: string;
    employeeId: string;
    isArchived: boolean;
    createdAt: string;
    updatedAt: string;
    assignedEventCount?: number;
}

export interface OfficerEvent {
    id: string;
    eventName: string;
    eventDate: string;
    eventStartTime: string;
    eventEndTime: string;
    lateTime: string;
    eventLocation: string;
    accessStartsAt?: string;
    accessEndsAt?: string;
}

export interface OfficerStudent {
    id: string;
    username: string;
    firstName: string;
    middleName?: string;
    lastName: string;
    studentId: string | null;
    studentStrand: string | null;
    studentSection: string | null;
    profilePictureUrl: string | null;
    isArchived: boolean;
}

export interface OfficerAttendanceRecord {
    id: string;
    userId: string;
    username: string;
    studentId: string | null;
    studentStrand: string | null;
    studentSection: string | null;
    isLate: boolean;
    attendedAt: string;
}

export interface OfficerFormData {
    username: string;
    firstName: string;
    middleName?: string;
    lastName: string;
    email: string;
    employeeId: string;
    password?: string;
}

export const loginOfficer = async (employeeId: string, password: string) => {
    const response = await apiFetch("/auth/officer/login", {
        method: "POST",
        body: JSON.stringify({ employeeId, password }),
    });
    return response.json() as Promise<{ officer: AttendanceOfficer }>;
};

export const getOfficerSelf = async () => {
    const response = await apiFetch("/officers/me");
    return response.json() as Promise<{ officer: AttendanceOfficer; events: OfficerEvent[] }>;
};

export const getOfficerManagementList = async (archived: boolean, search = "") => {
    const params = new URLSearchParams({ archived: String(archived) });
    if (search.trim()) params.set("search", search.trim());
    const response = await apiFetch(`/officers/management?${params}`);
    return response.json() as Promise<{ officers: AttendanceOfficer[] }>;
};

export const createOfficer = async (form: OfficerFormData & { password: string }) => {
    const response = await apiFetch("/officers/management", {
        method: "POST",
        body: JSON.stringify(form),
    });
    return response.json() as Promise<{ officer: AttendanceOfficer; notificationStatus: "sent" | "failed"; notificationError?: string }>;
};

export const updateOfficer = async (id: string, form: OfficerFormData) => {
    const response = await apiFetch(`/officers/management/${id}`, {
        method: "PUT",
        body: JSON.stringify(form),
    });
    return response.json() as Promise<{ officer: AttendanceOfficer }>;
};

export const changeOfficerArchiveStatus = async (ids: string[], archived: boolean) => {
    const response = await apiFetch(`/officers/management/${archived ? "archive" : "restore"}`, {
        method: "PATCH",
        body: JSON.stringify({ ids }),
    });
    return response.json() as Promise<{ message: string }>;
};

export const getOfficerStudent = async (id: string, eventId: string) => {
    const response = await apiFetch(`/officers/students/${id}?eventId=${encodeURIComponent(eventId)}`);
    return response.json() as Promise<{ student: OfficerStudent }>;
};

export const checkOfficerAttendance = async (eventId: string, userId: string) => {
    const response = await apiFetch(`/officers/attendance/check/${eventId}/${userId}`);
    return response.json() as Promise<{ canMark: boolean; alreadyMarked: boolean }>;
};

export const markOfficerAttendance = async (eventId: string, userId: string) => {
    const response = await apiFetch("/officers/attendance/mark", {
        method: "POST",
        body: JSON.stringify({ eventId, userId }),
    });
    return response.json();
};

export const getOfficerEventAttendance = async (eventId: string) => {
    const response = await apiFetch(`/officers/attendance/events/${eventId}`);
    return response.json() as Promise<{ records: OfficerAttendanceRecord[] }>;
};

export const getEventOfficerAssignments = async (eventId: string) => {
    const response = await apiFetch(`/officers/events/${eventId}/assignments`);
    return response.json() as Promise<{ assignments: Pick<AttendanceOfficer, "id" | "username" | "email" | "employeeId">[] }>;
};

export const updateEventOfficerAssignments = async (eventId: string, officerIds: string[]) => {
    const response = await apiFetch(`/officers/events/${eventId}/assignments`, {
        method: "PUT",
        body: JSON.stringify({ officerIds }),
    });
    return response.json() as Promise<{ assignments: Pick<AttendanceOfficer, "id" | "username" | "email" | "employeeId">[] }>;
};

export const searchOfficerCandidates = async (
    search = "",
    schedule?: { eventId?: string; eventDate: string; eventStartTime: string; eventEndTime: string },
) => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (schedule) {
        params.set("eventDate", schedule.eventDate);
        params.set("eventStartTime", schedule.eventStartTime);
        params.set("eventEndTime", schedule.eventEndTime);
        if (schedule.eventId) params.set("eventId", schedule.eventId);
    }
    const response = await apiFetch(`/officers/management/candidates?${params}`);
    return (await response.json() as { officers: AttendanceOfficer[] }).officers;
};
