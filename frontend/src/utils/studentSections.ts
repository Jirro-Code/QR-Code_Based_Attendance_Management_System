export const sectionsByStrand = {
    ICT: 5,
    HRCTO: 11,
    GAS: 3,
    AAD: 2,
    HUMSS: 9,
    ABM: 10,
    STEM: 12,
} as const;

export type StudentStrand = keyof typeof sectionsByStrand;

export const getSectionsForStrand = (strand: string) => {
    const count = sectionsByStrand[strand as StudentStrand];
    return count ? Array.from({ length: count }, (_, index) => `12-${index + 1}`) : [];
};

export const isValidStrandSection = (strand: string, section: string) =>
    getSectionsForStrand(strand).includes(section);
