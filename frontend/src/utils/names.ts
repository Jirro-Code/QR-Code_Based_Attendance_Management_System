export type NameParts = { firstName: string; middleName: string; lastName: string };

export const toMiddleInitials = (middleName: string) => {
    const words = middleName.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return "";
    if (words.length === 1 && words[0].includes(".")) {
        const letters = words[0].replace(/[^\p{L}]/gu, "").toUpperCase();
        return letters ? `${letters}.` : "";
    }
    const initials = words
        .map((word) => word.replace(/[^\p{L}]/gu, "").charAt(0).toUpperCase())
        .join("");
    return initials ? `${initials}.` : "";
};

export const joinName = ({ firstName, middleName, lastName }: NameParts) =>
    [firstName.trim(), toMiddleInitials(middleName), lastName.trim()].filter(Boolean).join(" ");
