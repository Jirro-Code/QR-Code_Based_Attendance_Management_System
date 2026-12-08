import { useCallback, useState } from "react";
import { ApiError } from "../services/error";
import { getStudentGroups, getStudentsByGroup, type StudentGroup, type User } from "../services/users";

export const useStudentDirectory = (archived: boolean) => {
    const [strands, setStrands] = useState<StudentGroup[]>([]);
    const [sections, setSections] = useState<StudentGroup[]>([]);
    const [students, setStudents] = useState<User[]>([]);
    const [selectedStrand, setSelectedStrand] = useState<string | null>(null);
    const [selectedSection, setSelectedSection] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState("");

    const request = useCallback(async <T,>(load: () => Promise<T>, fallback: string): Promise<T> => {
        setError("");
        try {
            return await load();
        } catch (cause) {
            const message = cause instanceof ApiError
                ? cause.message
                : cause instanceof Error ? cause.message : fallback;
            setError(message || fallback);
            if (!(cause instanceof ApiError)) console.error(fallback, cause);
            throw cause;
        }
    }, []);

    const loadStrands = useCallback(async () => {
        setIsLoading(true);
        try {
            const response = await request(() => getStudentGroups(archived), "Unable to load student strands.");
            setStrands(response.groups);
            return response.groups;
        } finally {
            setIsLoading(false);
        }
    }, [archived, request]);

    const loadSections = useCallback(async (strand: string) => {
        setIsLoading(true);
        try {
            const response = await request(() => getStudentGroups(archived, strand), "Unable to load student sections.");
            setSections(response.groups);
            return response.groups;
        } finally {
            setIsLoading(false);
        }
    }, [archived, request]);

    const loadStudents = useCallback(async (strand: string, section: string) => {
        setIsLoading(true);
        try {
            const response = await request(() => getStudentsByGroup(archived, strand, section), "Unable to load students.");
            setStudents(response.users);
            return response.users;
        } finally {
            setIsLoading(false);
        }
    }, [archived, request]);

    const selectStrand = useCallback(async (strand: string) => {
        setSelectedStrand(strand);
        setSelectedSection(null);
        setStudents([]);
        await loadSections(strand);
    }, [loadSections]);

    const selectSection = useCallback(async (section: string) => {
        if (!selectedStrand) return;
        setSelectedSection(section);
        await loadStudents(selectedStrand, section);
    }, [loadStudents, selectedStrand]);

    const backToStrands = useCallback(() => {
        setSelectedStrand(null);
        setSelectedSection(null);
        setSections([]);
        setStudents([]);
        setError("");
    }, []);

    const backToSections = useCallback(() => {
        setSelectedSection(null);
        setStudents([]);
        setError("");
    }, []);

    const refresh = useCallback(async () => {
        await loadStrands();
        if (selectedStrand) await loadSections(selectedStrand);
        if (selectedStrand && selectedSection) await loadStudents(selectedStrand, selectedSection);
    }, [loadSections, loadStrands, loadStudents, selectedSection, selectedStrand]);

    return {
        strands,
        sections,
        students,
        selectedStrand,
        selectedSection,
        isLoading,
        error,
        loadStrands,
        selectStrand,
        selectSection,
        backToStrands,
        backToSections,
        refresh,
        setError,
    };
};
