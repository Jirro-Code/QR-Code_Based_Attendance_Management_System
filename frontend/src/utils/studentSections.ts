export const sectionsByStrand = {
    ICT: 5,
    HRCTO: 12,
    GAS: 1,
    AAD: 1,
    HUMSS: 8,
    ABM: 8,
    STEM: 14,
} as const;

export type StudentStrand = keyof typeof sectionsByStrand;

export const getSectionsForStrand = (strand: string) => {
    const count = sectionsByStrand[strand as StudentStrand];
    return count ? Array.from({ length: count }, (_, index) => `12-${index + 1}`) : [];
};

export const isValidStrandSection = (strand: string, section: string) =>
    getSectionsForStrand(strand).includes(section);
