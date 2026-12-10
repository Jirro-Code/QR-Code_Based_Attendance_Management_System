import { apiFetch } from "./http";

export type ApplicationType = "student" | "admin";
export type ApplicationStatus = "pending" | "approved" | "rejected";
export type DuplicateCheckFields = {
    email: string;
    username?: string;
    studentId?: string;
    studentLRN?: string;
    employeeId?: string;
};

export type ApplicationRecord = {
    id: string;
    username: string;
    email: string;
    studentLRN?: string;
    studentId?: string;
    employeeId?: string;
    studentStrand?: string;
    studentSection?: string;
    profilePictureUrl: string | null;
    idPictureUrl: string | null;
    status: ApplicationStatus;
    rejectionReason: string | null;
    reviewedAt: string | null;
    rejectedAt: string | null;
    rejectionEmailStatus: string;
    rejectionEmailSentAt: string | null;
    rejectionEmailLastAttemptAt: string | null;
    rejectionEmailAttempts: number;
    rejectionEmailLastError: string | null;
    submittedAt: string;
};

export type ApplicationSubmissionLimit = {
    limit: number;
    submissionCount: number;
    remaining: number;
    resetAt: string;
    message: string | null;
};

const responseJson = async <T>(response: Response) => response.json() as Promise<T>;

export const getApplicationSubmissionLimit = async () =>
    responseJson<ApplicationSubmissionLimit>(await apiFetch("/applications/submission-limit"));

export const submitApplication = (type: ApplicationType, form: FormData, idempotencyKey: string) =>
    apiFetch(`/applications/${type}`, {
        method: "POST",
        body: form,
        headers: { "Idempotency-Key": idempotencyKey },
    });

export const checkRegisteredAccountDuplicates = async (
    type: ApplicationType,
    fields: DuplicateCheckFields,
) => {
    const query = new URLSearchParams({ type, email: fields.email });
    if (fields.username) query.set("username", fields.username);
    if (fields.studentId) query.set("studentId", fields.studentId);
    if (fields.studentLRN) query.set("studentLRN", fields.studentLRN);
    if (fields.employeeId) query.set("employeeId", fields.employeeId);
    const response = await apiFetch(`/applications/check-registered-accounts?${query}`);
    return responseJson<{ duplicateFields: string[] }>(response);
};

export const getApplications = async (
    type: ApplicationType,
    status: ApplicationStatus | "all",
    search: string,
) => {
    const query = new URLSearchParams({ status, search });
    const response = await apiFetch(`/applications/${type}?${query}`);
    return responseJson<{ applications: ApplicationRecord[] }>(response);
};

export const getApplication = async (type: ApplicationType, id: string) => {
    const response = await apiFetch(`/applications/${type}/${id}`);
    return responseJson<{ application: ApplicationRecord }>(response);
};

export const approveApplication = (type: ApplicationType, id: string) =>
    apiFetch(`/applications/${type}/${id}/approve`, { method: "POST" });

export const rejectApplication = (type: ApplicationType, id: string, reason: string) =>
    apiFetch(`/applications/${type}/${id}/reject`, {
        method: "POST",
        body: JSON.stringify({ reason }),
    });

export const retryRejectionEmail = (type: ApplicationType, id: string) =>
    apiFetch(`/applications/${type}/${id}/retry-email`, { method: "POST" });

export const deleteRejectedApplication = (type: ApplicationType, id: string) =>
    apiFetch(`/applications/${type}/${id}`, { method: "DELETE" });
