import { useState } from "react";

export const useAttendanceFilterState = () => {
    const [selectedStrands, setSelectedStrands] = useState<string[]>([]);
    const [selectedSections, setSelectedSections] = useState<string[]>([]);

    const apply = (strands: string[], sections: string[]) => {
        const normalizedStrands = [...new Set(strands)];
        const strandSet = new Set(normalizedStrands);
        setSelectedStrands(normalizedStrands);
        setSelectedSections([...new Set(sections)].filter((pair) => strandSet.has(pair.split("|")[0] ?? "")));
    };

    const clear = () => apply([], []);

    return { selectedStrands, selectedSections, apply, clear };
};
