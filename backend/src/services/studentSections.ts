import { userStrandSchema } from "../db/schema.ts";
import type { z } from "zod";

type UserStrand = z.infer<typeof userStrandSchema>;

const sectionCounts: Record<UserStrand, number> = {
    ICT: 5,
    HRCTO: 11,
    GAS: 3,
    AAD: 2,
    HUMSS: 9,
    ABM: 10,
    STEM: 12,
};

export const isValidStudentSection = (strand: UserStrand, section: string) => {
    const count = sectionCounts[strand];
    const match = /^12-(\d+)$/.exec(section);
    return Boolean(match && Number(match[1]) >= 1 && Number(match[1]) <= count);
};
