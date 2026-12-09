import { useCallback, useRef, useState } from "react";
import { ApiError } from "../services/error";
import {
    archiveStudents,
    getStudentGroups,
    getStudentsByGroup,
    restoreStudents,
    searchStudents as searchStudentsRequest,
    type StudentGroup,
    type User,
} from "../services/users";

type StudentAction = "archive" | "restore" | null;

export const useStudentDirectory = (archived: boolean) => {
    const [strands, setStrands] = useState<StudentGroup[]>([]);
    const [sections, setSections] = useState<StudentGroup[]>([]);
    const [students, setStudents] = useState<User[]>([]);
    const [selectedStrand, setSelectedStrand] = useState<string | null>(null);
    const [selectedSection, setSelectedSection] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isSearching, setIsSearching] = useState(false);
    const [searchResults, setSearchResults] = useState<User[]>([]);
    const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
    const [groupStudentIds, setGroupStudentIds] = useState<Record<string, string[]>>({});
    const [action, setAction] = useState<StudentAction>(null);
    const [error, setError] = useState("");
    const actionInFlight = useRef(false);
    const searchSequence = useRef(0);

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

    const search = useCallback(async (query: string) => {
        const sequence = ++searchSequence.current;
        setIsSearching(true);
        try {
            const response = await request(() => searchStudentsRequest(query, archived), "Unable to search student records.");
            if (sequence === searchSequence.current) setSearchResults(response.users);
            return response.users;
        } finally {
            if (sequence === searchSequence.current) setIsSearching(false);
        }
    }, [archived, request]);

    const setGroupSelected = useCallback(async (strand: string, section: string | undefined, selected: boolean) => {
        const response = await request(
            () => getStudentsByGroup(archived, strand, section),
            "Unable to load students for this selection.",
        );
        const ids = response.users.map((student) => student.id);
        const key = `${strand}\u0000${section ?? ""}`;
        setGroupStudentIds((current) => ({ ...current, [key]: ids }));
        const groupIds = new Set(ids);
        setSelectedStudentIds((current) => selected
            ? [...new Set([...current, ...ids])]
            : current.filter((id) => !groupIds.has(id)));
        return ids;
    }, [archived, request]);

    const isGroupSelected = useCallback((strand: string, section?: string) => {
        const ids = groupStudentIds[`${strand}\u0000${section ?? ""}`];
        return Boolean(ids?.length && ids.every((id) => selectedStudentIds.includes(id)));
    }, [groupStudentIds, selectedStudentIds]);

    const toggleStudentSelection = useCallback((id: string) => {
        setSelectedStudentIds((current) => current.includes(id)
            ? current.filter((studentId) => studentId !== id)
            : [...current, id]);
    }, []);

    const setStudentsSelected = useCallback((ids: string[], selected: boolean) => {
        const groupIds = new Set(ids);
        setSelectedStudentIds((current) => selected
            ? [...new Set([...current, ...ids])]
            : current.filter((id) => !groupIds.has(id)));
    }, []);

    const clearSelection = useCallback(() => setSelectedStudentIds([]), []);

    const updateSelectedStudents = useCallback(async (ids: string[], shouldArchive: boolean) => {
        if (actionInFlight.current) throw new Error("A student archive request is already in progress.");
        actionInFlight.current = true;
        setAction(shouldArchive ? "archive" : "restore");
        try {
            const result = await request(
                () => shouldArchive ? archiveStudents(ids) : restoreStudents(ids),
                shouldArchive ? "Unable to archive selected students." : "Unable to restore selected students.",
            );
            setSelectedStudentIds([]);
            setGroupStudentIds({});
            return result;
        } finally {
            actionInFlight.current = false;
            setAction(null);
        }
    }, [request]);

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
        const nextStrands = await loadStrands();
        if (selectedStrand && nextStrands.some((group) => group.name === selectedStrand)) {
            const nextSections = await loadSections(selectedStrand);
            if (selectedSection && nextSections.some((group) => group.name === selectedSection)) {
                await loadStudents(selectedStrand, selectedSection);
            } else if (selectedSection) {
                setSelectedSection(null);
                setStudents([]);
            }
        } else if (selectedStrand) {
            setSelectedStrand(null);
            setSelectedSection(null);
            setSections([]);
            setStudents([]);
        }
    }, [loadSections, loadStrands, loadStudents, selectedSection, selectedStrand]);

    return {
        strands,
        sections,
        students,
        selectedStrand,
        selectedSection,
        isLoading,
        isSearching,
        searchResults,
        selectedStudentIds,
        action,
        error,
        loadStrands,
        search,
        selectStrand,
        selectSection,
        backToStrands,
        backToSections,
        refresh,
        setGroupSelected,
        isGroupSelected,
        toggleStudentSelection,
        setStudentsSelected,
        clearSelection,
        updateSelectedStudents,
        setError,
    };
};
