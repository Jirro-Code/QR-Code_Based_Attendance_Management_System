import { useCallback, useEffect, useState } from "react";
import {
    changeOfficerArchiveStatus,
    createOfficer,
    getOfficerManagementList,
    updateOfficer,
    type AttendanceOfficer,
    type OfficerFormData,
} from "../services/officers";

export const useOfficerManagement = (archived: boolean, search: string) => {
    const [result, setResult] = useState<{
        key: string;
        officers: AttendanceOfficer[];
        error: string;
    }>({ key: "", officers: [], error: "" });
    const [busy, setBusy] = useState(false);
    const [actionError, setActionError] = useState("");
    const [notice, setNotice] = useState("");
    const key = `${archived ? "archived" : "active"}:${search}`;

    const load = useCallback(async () => {
        try {
            const result = await getOfficerManagementList(archived, search);
            setResult({ key, officers: result.officers, error: "" });
            return true;
        } catch (cause) {
            setResult({
                key,
                officers: [],
                error: cause instanceof Error ? cause.message : "Unable to load attendance officers.",
            });
            return false;
        }
    }, [archived, key, search]);

    useEffect(() => {
        let current = true;
        getOfficerManagementList(archived, search)
            .then(({ officers }) => {
                if (current) setResult({ key, officers, error: "" });
            })
            .catch((cause: unknown) => {
                if (current) {
                    setResult({
                        key,
                        officers: [],
                        error: cause instanceof Error ? cause.message : "Unable to load attendance officers.",
                    });
                }
            });
        return () => { current = false; };
    }, [archived, key, search]);

    const save = async (form: OfficerFormData, officer?: AttendanceOfficer) => {
        setBusy(true);
        setActionError("");
        setNotice("");
        try {
            if (officer) await updateOfficer(officer.id, form);
            else await createOfficer(form as OfficerFormData & { password: string });
            const refreshed = await load();
            if (!refreshed) return false;
            setNotice(officer ? "Attendance officer updated." : "Attendance officer created.");
            return true;
        } catch (cause) {
            setActionError(cause instanceof Error ? cause.message : "Unable to save attendance officer.");
            return false;
        } finally {
            setBusy(false);
        }
    };

    const changeArchiveStatus = async (ids: string[]) => {
        setBusy(true);
        setActionError("");
        setNotice("");
        try {
            await changeOfficerArchiveStatus(ids, !archived);
            const refreshed = await load();
            if (!refreshed) return false;
            setNotice(archived ? "Attendance officers restored." : "Attendance officers archived.");
            return true;
        } catch (cause) {
            setActionError(cause instanceof Error ? cause.message : "Unable to update officer accounts.");
            return false;
        } finally {
            setBusy(false);
        }
    };

    return {
        officers: result.key === key ? result.officers : [],
        isLoading: result.key !== key,
        busy,
        error: actionError || (result.key === key ? result.error : ""),
        notice,
        setError: setActionError,
        load,
        save,
        changeArchiveStatus,
    };
};
