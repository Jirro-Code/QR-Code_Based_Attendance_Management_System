import { useEffect, useState } from "react";
import { searchOfficerCandidates, type AttendanceOfficer } from "../services/officers";

export const useOfficerCandidates = (
    search: string,
    schedule?: { eventId?: string; eventDate: string; eventStartTime: string; eventEndTime: string },
    refreshKey = 0,
) => {
    const key = `${search}|${schedule?.eventId ?? ""}|${schedule?.eventDate ?? ""}|${schedule?.eventStartTime ?? ""}|${schedule?.eventEndTime ?? ""}|${refreshKey}`;
    const [result, setResult] = useState<{
        key: string | null;
        officers: AttendanceOfficer[];
        error: string;
    }>({ key: null, officers: [], error: "" });

    useEffect(() => {
        let current = true;
        searchOfficerCandidates(search, schedule)
            .then((officers) => { if (current) setResult({ key, officers, error: "" }); })
            .catch((cause: unknown) => {
                if (current) setResult({
                    key,
                    officers: [],
                    error: cause instanceof Error ? cause.message : "Unable to load officer accounts.",
                });
            });
        return () => { current = false; };
    }, [key, search, schedule]);

    return {
        officers: result.key === key ? result.officers : [],
        isLoading: result.key !== key,
        error: result.key === key ? result.error : "",
    };
};
