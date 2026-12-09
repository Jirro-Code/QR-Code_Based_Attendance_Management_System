import type { Attendance } from "../services/attendance";

export const matchesAttendanceFilters = (
    attendance: Pick<Attendance, "strand" | "section">,
    strands: string[],
    strandSections: string[],
) => {
    if (strands.length === 0 && strandSections.length === 0) return true;
    const applicableStrands = [...new Set([...strands, ...strandSections.map((pair) => pair.split("|")[0] ?? "")])];
    return applicableStrands.some((strand) => {
        if (attendance.strand !== strand) return false;
        const selectedSections = strandSections
            .filter((pair) => pair.startsWith(`${strand}|`))
            .map((pair) => pair.slice(strand.length + 1));
        return selectedSections.length === 0 || selectedSections.includes(attendance.section ?? "");
    });
};
