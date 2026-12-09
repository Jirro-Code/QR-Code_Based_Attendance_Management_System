import { useCallback, useEffect, useRef, useState } from "react";
import {
    approveApplication,
    deleteRejectedApplication,
    getApplication,
    getApplications,
    rejectApplication,
    retryRejectionEmail,
    type ApplicationRecord,
    type ApplicationStatus,
    type ApplicationType,
} from "../services/applications";
import { ApiError } from "../services/error";

type ApplicationAction = "approve" | "reject" | "delete" | "retry";

export const useApplicants = (
    type: ApplicationType,
    status: ApplicationStatus | "all",
    search: string,
) => {
    const [applications, setApplications] = useState<ApplicationRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState<{ message: string; kind: "success" | "warning" } | null>(null);
    const actionInProgress = useRef(false);

    const refresh = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const result = await getApplications(type, status, search.trim());
            setApplications(result.applications);
        } catch (requestError) {
            setError(requestError instanceof ApiError ? requestError.message : "Unable to load applications.");
        } finally {
            setLoading(false);
        }
    }, [type, status, search]);

    useEffect(() => {
        const timer = window.setTimeout(() => void refresh(), search ? 250 : 0);
        return () => window.clearTimeout(timer);
    }, [refresh, search]);

    const loadDetails = useCallback(async (id: string) => {
        setError("");
        try {
            const result = await getApplication(type, id);
            return result.application;
        } catch (requestError) {
            setError(requestError instanceof ApiError ? requestError.message : "Unable to load application details.");
            return null;
        }
    }, [type]);

    const performAction = useCallback(async (
        application: ApplicationRecord,
        action: ApplicationAction,
        rejectionReason = "",
    ) => {
        if (actionInProgress.current) return false;
        const normalizedReason = rejectionReason.trim();
        if (action === "reject" && !normalizedReason) {
            setError("A rejection reason is required.");
            return false;
        }
        if (action === "reject" && normalizedReason.length > 2000) {
            setError("The rejection reason must be 2000 characters or fewer.");
            return false;
        }

        actionInProgress.current = true;
        setBusyId(application.id);
        setError("");
        setNotice(null);
        try {
            if (action === "approve") {
                await approveApplication(type, application.id);
                setNotice({ message: "Application approved and account created.", kind: "success" });
            } else if (action === "reject") {
                const response = await rejectApplication(type, application.id, normalizedReason);
                const result = await response.json() as {
                    notificationStatus?: string;
                    notificationError?: string;
                    imageCleanupStatus?: string;
                    imageCleanupError?: string;
                };
                const warnings = [
                    result.notificationStatus === "failed" ? result.notificationError ?? "The notification email could not be delivered." : null,
                    result.imageCleanupStatus === "failed" ? result.imageCleanupError ?? "Uploaded application images could not be deleted." : null,
                ].filter(Boolean);
                setNotice(warnings.length
                    ? { message: `Application rejected. ${warnings.join(" ")}`, kind: "warning" }
                    : { message: "Application rejected and the applicant was notified.", kind: "success" });
            } else if (action === "delete") {
                await deleteRejectedApplication(type, application.id);
                setNotice({ message: "Rejected application and its images were permanently deleted.", kind: "success" });
            } else {
                await retryRejectionEmail(type, application.id);
                setNotice({ message: "Rejection email sent.", kind: "success" });
            }
            await refresh();
            return true;
        } catch (requestError) {
            await refresh();
            setError(requestError instanceof ApiError
                ? requestError.message
                : "The requested action could not be completed.");
            console.error(`Unable to ${action} application:`, requestError);
            return false;
        } finally {
            actionInProgress.current = false;
            setBusyId(null);
        }
    }, [refresh, type]);

    const performBulkAction = useCallback(async (
        selectedApplications: ApplicationRecord[],
        action: "approve" | "reject",
        rejectionReason = "",
    ) => {
        if (actionInProgress.current || selectedApplications.length === 0) return false;
        const reason = rejectionReason.trim();
        if (action === "reject" && !reason) {
            setError("A rejection reason is required.");
            return false;
        }

        actionInProgress.current = true;
        setBusyId("bulk");
        setError("");
        setNotice(null);
        const failures: string[] = [];
        const warnings: string[] = [];
        try {
            for (const application of selectedApplications) {
                try {
                    if (action === "approve") {
                        await approveApplication(type, application.id);
                    } else {
                        const response = await rejectApplication(type, application.id, reason);
                        const result = await response.json() as {
                            notificationStatus?: string;
                            notificationError?: string;
                            imageCleanupStatus?: string;
                            imageCleanupError?: string;
                        };
                        if (result.notificationStatus === "failed") warnings.push(`${application.completeName}: ${result.notificationError ?? "email delivery failed"}`);
                        if (result.imageCleanupStatus === "failed") warnings.push(`${application.completeName}: ${result.imageCleanupError ?? "application image cleanup failed"}`);
                    }
                } catch (cause) {
                    failures.push(`${application.completeName}: ${cause instanceof Error ? cause.message : "request failed"}`);
                }
            }
            await refresh();
            const completedCount = selectedApplications.length - failures.length;
            if (failures.length) {
                setNotice({
                    message: `${completedCount} of ${selectedApplications.length} applications were processed. ${failures.join(" ")}`,
                    kind: "warning",
                });
            } else if (warnings.length) {
                setNotice({
                    message: `${completedCount} application(s) were processed. ${warnings.join(" ")}`,
                    kind: "warning",
                });
            } else {
                setNotice({
                    message: `${completedCount} application(s) ${action === "approve" ? "approved" : "rejected"}.`,
                    kind: "success",
                });
            }
            return true;
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Unable to process selected applications.");
            return false;
        } finally {
            actionInProgress.current = false;
            setBusyId(null);
        }
    }, [refresh, type]);

    return {
        applications,
        loading,
        busyId,
        error,
        notice,
        refresh,
        loadDetails,
        performAction,
        performBulkAction,
        clearError: () => setError(""),
    };
};
