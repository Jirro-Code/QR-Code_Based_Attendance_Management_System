import { useEffect, useState } from "react";
import { searchOfficerCandidates, type AttendanceOfficer } from "../services/officers";

export const useOfficerCandidates = (search: string) => {
    const [result, setResult] = useState<{
        search: string | null;
        officers: AttendanceOfficer[];
        error: string;
    }>({ search: null, officers: [], error: "" });

    useEffect(() => {
        let current = true;
        searchOfficerCandidates(search)
            .then((officers) => { if (current) setResult({ search, officers, error: "" }); })
            .catch((cause: unknown) => {
                if (current) setResult({
                    search,
                    officers: [],
                    error: cause instanceof Error ? cause.message : "Unable to load officer accounts.",
                });
            });
        return () => { current = false; };
    }, [search]);

    return {
        officers: result.search === search ? result.officers : [],
        isLoading: result.search !== search,
        error: result.search === search ? result.error : "",
    };
};
