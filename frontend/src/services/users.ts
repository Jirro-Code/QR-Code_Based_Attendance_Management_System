import {apiFetch} from "./http";

export interface User {
    role: "admin" | "user";
    id: string;
    profilePictureUrl: string | null;
    profilePicture: File | null;
    username: string;
    firstName: string;
    middleName: string;
    lastName: string;
    employeeId: string | null;
    email: string;
    password: string;
    studentId: string;
    studentLRN: string;
    studentStrand: string;
    studentSection: string;
    createdAt: string;
    updatedAt: string;
    isArchived: boolean;
}

export interface StudentGroup {
    name: string;
    studentCount: number;
}

export const getSelf = async () => {
    const response = await apiFetch("/users/me", {
        method: "GET",
        credentials: "include"
    });
    return response.json();
}

export const getUserById = async (id: string) => {
    const response = await apiFetch(`/users/userId/${id}`, {
        method: "GET",
        credentials: "include"
    });
    return response.json();
}

export const getProfilePictureById = async (id: string) => {
    const response = await apiFetch(`/users/profile-picture/${id}`, {
        method: "GET",
        credentials: "include"
    });
    return response.json();
}

export const getUsersByRole = async (role: string) => {
    const response = await apiFetch(`/users/role/${role}`, {
        method: "GET",
        credentials: "include"
    });
    return response.json();
}

export const getStudentGroups = async (archived: boolean, strand?: string) => {
    const params = new URLSearchParams({ archived: String(archived) });
    if (strand) params.set("strand", strand);
    const response = await apiFetch(`/users/student-groups?${params.toString()}`, {
        method: "GET",
        credentials: "include",
    });
    return response.json() as Promise<{ groups: StudentGroup[] }>;
}

export const getStudentsByGroup = async (archived: boolean, strand: string, section?: string) => {
    const params = new URLSearchParams({ archived: String(archived), strand });
    if (section) params.set("section", section);
    else params.delete("section");
    const response = await apiFetch(`/users/students-by-group?${params.toString()}`, {
        method: "GET",
        credentials: "include",
    });
    return response.json() as Promise<{ users: User[] }>;
}

export const searchStudents = async (query: string, archived: boolean) => {
    const params = new URLSearchParams({ search: query, archived: String(archived) });
    const response = await apiFetch(`/users/students/search?${params.toString()}`, {
        method: "GET",
        credentials: "include",
    });
    return response.json() as Promise<{ users: User[] }>;
}

export const archiveStudents = async (ids: string[]) => {
    const response = await apiFetch("/users/students/archive-bulk", {
        method: "PATCH",
        body: JSON.stringify({ ids }),
    });
    return response.json() as Promise<{ message: string; updatedCount: number }>;
}

export const restoreStudents = async (ids: string[]) => {
    const response = await apiFetch("/users/students/restore-bulk", {
        method: "PATCH",
        body: JSON.stringify({ ids }),
    });
    return response.json() as Promise<{ message: string; updatedCount: number }>;
}

export const searchUsers = async (query: string) => {
    const response = await apiFetch(`/users/search?search=${encodeURIComponent(query)}`, {
        method: "GET",
        credentials: "include"
    });
    return response.json();
}

export type UpdateUserPayload = Partial<User> & {
    currentPassword?: string;
};

export const updateUser = async (id: string, userData: UpdateUserPayload) => {
    const formData = new FormData();
    
    Object.entries(userData).forEach(([key, value]) => {
        if (key === "employeeId" && value === null) {
            formData.append(key, "");
        } else if (key !== "profilePicture" && value !== null && value !== undefined) {
            formData.append(key, String(value));
        }
    });
    
    if (userData.profilePicture) {
        formData.append("profilePicture", userData.profilePicture);
    }
    
    const response = await apiFetch(`/users/update/${id}`, {
        method: "PUT",
        body: formData,
        credentials: "include"
    });
    return response.json();
}

export const changePassword = async (currentPassword: string, newPassword: string) => {
    const response = await apiFetch("/users/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
        credentials: "include"
    });
    return response.json();
}

export const getPasswordChangeStatus = async () => {
    const response = await apiFetch("/users/change-password/status", {
        method: "GET",
        credentials: "include"
    });
    return response.json();
}

export const verifyCurrentPassword = async (currentPassword: string) => {
    const response = await apiFetch("/users/change-password/verify", {
        method: "POST",
        body: JSON.stringify({ currentPassword }),
        credentials: "include"
    });
    return response.json();
}

export const updateUserPassword = async (email: string, newPassword: string, role: "user" | "admin" | "officer") => {
    const response = await apiFetch(`/users/update-password/${email}`, {
        method: "PATCH",
        body: JSON.stringify({ password: newPassword, role }),
    });
    return response.json();
}

export const archiveUser = async (id: string) => {
    const response = await apiFetch(`/users/archive/${id}`, {
        method: "PATCH",
        credentials: "include"
    });
    return response.json().catch(() => null);
}

export const unarchiveUser = async (id: string) => {
    const response = await apiFetch(`/users/unarchive/${id}`, {
        method: "PATCH",
        credentials: "include"
    });
    return response.json().catch(() => null);
}