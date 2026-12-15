import { userStrandSchema } from "../db/schema.ts";
import type { z } from "zod";

type UserStrand = z.infer<typeof userStrandSchema>;

const sectionCounts: Record<UserStrand, number> = {
    ICT: 5,
    HRCTO: 12,
    GAS: 1,
    AAD: 1,
    HUMSS: 8,
    ABM: 8,
    STEM: 14,
};

export const isValidStudentSection = (strand: UserStrand, section: string) => {
    const count = sectionCounts[strand];
    const match = /^12-(\d+)$/.exec(section);
    return Boolean(match && Number(match[1]) >= 1 && Number(match[1]) <= count);
};
