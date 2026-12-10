import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Archive, ArchiveRestore, ArrowLeft, ArrowUpDown, ChevronLeft, ChevronRight, Users } from "lucide-react";
import { SearchBar } from "../../../components/SearchBar";
import { ManagementTable } from "../../../components/tables/ManagementTable";
import { UserListCell } from "../../../components/ListCells/UserListCell";
import { UpdateUserCard } from "../../../components/cards/UpdateCards/UpdateUserCard";
import { AttendanceHistoryCard } from "../../../components/cards/ViewCards/ViewAttendanceHistoryCard";
import { ArchiveUserCard } from "../../../components/cards/ArchiveCards/ArchiveUserCard";
import { UnarchiveUserCard } from "../../../components/cards/UnarchiveCards/UnarchiveUserCard";
import { NotificationCard } from "../../../components/cards/NotificationCard";
import { StudentBulkActionCard } from "../../../components/cards/ArchiveCards/StudentBulkActionCard";
import { ViewStudentCard } from "../../../components/cards/ViewCards/ViewStudentCard";
import { useStudentDirectory } from "../../../hooks/useStudentDirectory";
import type { User } from "../../../services/users";
import { Navbar } from "../../../components/Navbar";

type StudentDirectoryPageProps = {
    archived: boolean;
};

const pageSize = 10;

export const StudentDirectoryPage = ({ archived }: StudentDirectoryPageProps) => {
    const navigate = useNavigate();
    const directory = useStudentDirectory(archived);
    const { loadStrands, search: searchStudents } = directory;
    const [searchQuery, setSearchQuery] = useState("");
    const [appliedSearch, setAppliedSearch] = useState("");
    const [sortAscending, setSortAscending] = useState(true);
    const [page, setPage] = useState(1);
    const [selectedUser, setSelectedUser] = useState<Partial<User> | null>(null);
    const [showViewCard, setShowViewCard] = useState(false);
    const [showUpdateCard, setShowUpdateCard] = useState(false);
    const [showAttendanceHistoryCard, setShowAttendanceHistoryCard] = useState(false);
    const [showArchiveCard, setShowArchiveCard] = useState(false);
    const [showUnarchiveCard, setShowUnarchiveCard] = useState(false);
    const [showBulkActionCard, setShowBulkActionCard] = useState(false);
    const [showNotification, setShowNotification] = useState(false);
    const [notification, setNotification] = useState({ title: "", message: "" });

    useEffect(() => {
        window.scrollTo({ top: 0, left: 0 });
        void loadStrands().catch(() => undefined);
    }, [loadStrands]);

    useEffect(() => {
        if (!appliedSearch) return;
        void searchStudents(appliedSearch).catch(() => undefined);
    }, [appliedSearch, searchStudents]);

    const visibleGroups = useMemo(() => {
        const groups = directory.selectedStrand ? directory.sections : directory.strands;
        return [...groups].sort((left, right) => (sortAscending ? 1 : -1) * left.name.localeCompare(right.name));
    }, [directory.sections, directory.selectedStrand, directory.strands, sortAscending]);

    const visibleStudents = useMemo(() => {
        const students = appliedSearch ? directory.searchResults : directory.students;
        return [...students].sort((left, right) => (sortAscending ? 1 : -1) * (left.username ?? "").localeCompare(right.username ?? ""));
    }, [appliedSearch, directory.searchResults, directory.students, sortAscending]);

    const pageCount = Math.max(1, Math.ceil(visibleStudents.length / pageSize));
    const currentPage = Math.min(page, pageCount);
    const pagedStudents = visibleStudents.slice((currentPage - 1) * pageSize, currentPage * pageSize);
    const studentListVisible = Boolean(directory.selectedSection || appliedSearch);
    const visibleStudentIds = pagedStudents.map((student) => student.id);
    const allVisibleStudentsSelected = visibleStudentIds.length > 0
        && visibleStudentIds.every((id) => directory.selectedStudentIds.includes(id));
    const isBusy = directory.action !== null;
    const title = archived ? "Archived Students" : "Manage Students";

    const getGroupSelection = (groupName: string) => directory.isGroupSelected(
        directory.selectedStrand ?? groupName,
        directory.selectedStrand ? groupName : undefined,
    );

    const setVisibleGroupsSelected = async (selected: boolean) => {
        try {
            await Promise.all(visibleGroups.map((group) => directory.setGroupSelected(
                directory.selectedStrand ?? group.name,
                directory.selectedStrand ? group.name : undefined,
                selected,
            )));
        } catch {
            // The directory hook exposes fetch errors to the page.
        }
    };

    const allVisibleGroupsSelected = visibleGroups.length > 0 && visibleGroups.every((group) => getGroupSelection(group.name));

    const openStrand = async (strand: string) => {
        setPage(1);
        try {
            await directory.selectStrand(strand);
        } catch {
            // The directory hook exposes fetch errors to the page.
        }
    };

    const openSection = async (section: string) => {
        setPage(1);
        try {
            await directory.selectSection(section);
        } catch {
            // The directory hook exposes fetch errors to the page.
        }
    };

    const refreshDirectory = async () => {
        try {
            await directory.refresh();
            if (appliedSearch) await directory.search(appliedSearch);
        } catch {
            // The directory hook exposes fetch errors to the page.
        }
    };

    const confirmBulkAction = async () => {
        if (directory.selectedStudentIds.length === 0 || isBusy) return;
        try {
            const result = await directory.updateSelectedStudents(directory.selectedStudentIds, !archived);
            setShowBulkActionCard(false);
            await refreshDirectory();
            setShowNotification(true);
            setNotification({
                title: archived ? "Students restored" : "Students archived",
                message: `${result.updatedCount} student${result.updatedCount === 1 ? "" : "s"} ${archived ? "restored" : "archived"} successfully.`,
            });
        } catch {
            // The directory hook exposes errors in the confirmation card.
        }
    };

    const loadViewCard = (student: Partial<User>) => {
        setSelectedUser(student);
        setShowViewCard(true);
        setShowUpdateCard(false);
        setShowArchiveCard(false);
        setShowUnarchiveCard(false);
        setShowAttendanceHistoryCard(false);
        setShowNotification(false);
    };

    const loadEditCard = (student: Partial<User>) => {
        setSelectedUser(student);
        setShowViewCard(false);
        setShowUpdateCard(true);
        setShowArchiveCard(false);
        setShowUnarchiveCard(false);
        setShowNotification(false);
    };

    const loadEditCard2 = (student: Partial<User>) => {
        setSelectedUser(student);
        setShowViewCard(true);
        setShowUpdateCard(true);
        setShowArchiveCard(false);
        setShowUnarchiveCard(false);
        setShowNotification(false);
    };

    const updateNotification = async (updatedUser: Partial<User>) => {
        setSelectedUser(updatedUser);
        setShowUpdateCard(false);
        setShowViewCard(false);
        setShowNotification(true);
        setNotification({ title: "Student updated", message: `${updatedUser.username ?? "Student"} was updated successfully.` });
        await refreshDirectory();
    };

    const loadAttendanceHistoryCard = (student: Partial<User>) => {
        setSelectedUser(student);
        setShowAttendanceHistoryCard(true);
        setShowViewCard(true);
        setShowUpdateCard(false);
        setShowArchiveCard(false);
        setShowUnarchiveCard(false);
    };

    const handleClearSearch = () => {
        setSearchQuery("");
        setAppliedSearch("");
        setPage(1);
    };

    return (
        <div className="min-h-screen bg-slate-100">
            <Navbar dashPath="/admin-dashboard" profilePath="/admin-profile" />
            <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
                <button onClick={() => navigate("/admin-dashboard")} className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950">
                    <ArrowLeft size={17} /> Admin dashboard
                </button>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-slate-950">{title}</h1>
                        <p className="mt-2 text-sm text-slate-600">
                            {archived ? "Browse archived students by strand and section." : "Browse students by strand and section."}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <button onClick={() => navigate(archived ? "/manage-students" : "/archived-students")} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                            {archived ? <Users size={17} /> : <Archive size={17} />}
                            {archived ? "Manage students" : "Archived students"}
                        </button>
                    </div>
                </div>

                <div className="mt-5 max-w-xl">
                    <SearchBar
                        handleSearch={() => { setAppliedSearch(searchQuery.trim()); setPage(1); }}
                        searchQuery={searchQuery}
                        setSearchQuery={setSearchQuery}
                        isOnSearch={Boolean(appliedSearch)}
                        handleClearSearch={handleClearSearch}
                        placeholder="Search students by name, email, LRN, or Student ID..."
                    />
                </div>

                <nav aria-label="Student table navigation" className="mt-5 flex flex-wrap items-center gap-2 text-sm">
                    <button onClick={directory.backToStrands} className="font-semibold text-slate-700 hover:text-slate-950">{title}</button>
                    {directory.selectedStrand && (
                        <>
                            <span className="text-slate-400">/</span>
                            <button onClick={directory.backToSections} className={`font-semibold ${directory.selectedSection ? "text-slate-700 hover:text-slate-950" : "text-slate-950"}`}>
                                {directory.selectedStrand}
                            </button>
                        </>
                    )}
                    {directory.selectedSection && (
                        <>
                            <span className="text-slate-400">/</span>
                            <span aria-current="page" className="font-semibold text-slate-950">{directory.selectedSection}</span>
                        </>
                    )}
                    {directory.selectedStrand && !directory.selectedSection && (
                        <button onClick={directory.backToStrands} className="ml-auto inline-flex items-center gap-1 text-slate-600 hover:text-slate-950">
                            <ChevronLeft size={16} /> All strands
                        </button>
                    )}
                    {directory.selectedSection && (
                        <button onClick={directory.backToSections} className="ml-auto inline-flex items-center gap-1 text-slate-600 hover:text-slate-950">
                            <ChevronLeft size={16} /> Sections
                        </button>
                    )}
                </nav>

                {directory.error && !showBulkActionCard && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{directory.error}</p>}

                <section className="mt-4">
                    {directory.selectedStudentIds.length > 0 && (
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
                            <div className="flex flex-wrap items-center gap-3">
                                <span className="text-sm font-semibold text-slate-800">{directory.selectedStudentIds.length} selected</span>
                                <button
                                    type="button"
                                    onClick={() => studentListVisible
                                        ? directory.setStudentsSelected(visibleStudentIds, !allVisibleStudentsSelected)
                                        : void setVisibleGroupsSelected(!allVisibleGroupsSelected)}
                                    disabled={isBusy}
                                    className="text-sm font-medium text-slate-700 underline underline-offset-2 disabled:opacity-50"
                                >
                                    {(studentListVisible ? allVisibleStudentsSelected : allVisibleGroupsSelected) ? "Deselect all displayed" : "Select all displayed"}
                                </button>
                                <button type="button" onClick={directory.clearSelection} disabled={isBusy} className="text-sm font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50">Cancel selection</button>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowBulkActionCard(true)}
                                disabled={isBusy}
                                className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-white disabled:opacity-50 ${archived ? "bg-emerald-700 hover:bg-emerald-800" : "bg-red-700 hover:bg-red-800"}`}
                            >
                                {archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
                                {archived ? "Restore selected" : "Archive selected"}
                            </button>
                        </div>
                    )}
                    {directory.isLoading || (Boolean(appliedSearch) && directory.isSearching) ? (
                        <p className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Loading student records...</p>
                    ) : studentListVisible ? (
                        visibleStudents.length === 0 ? (
                            <p className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                                {appliedSearch ? "No students match this search." : "No students are in this section."}
                            </p>
                        ) : (
                            <>
                                <ManagementTable
                                    minWidth="min-w-[1140px]"
                                    headers={(
                                        <tr>
                                            <th className="w-12 px-4 py-3">
                                                <input
                                                    type="checkbox"
                                                    aria-label="Select all students on this page"
                                                    checked={allVisibleStudentsSelected}
                                                    onChange={() => directory.setStudentsSelected(visibleStudentIds, !allVisibleStudentsSelected)}
                                                    className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                                                />
                                            </th>
                                            <th className="px-4 py-3">#</th>
                                            <th className="px-4 py-3"><button onClick={() => setSortAscending((current) => !current)} className="inline-flex items-center gap-1">Student name <ArrowUpDown size={13} /></button></th>
                                            <th className="px-4 py-3">Student ID</th>
                                            <th className="px-4 py-3">LRN</th>
                                            <th className="px-4 py-3">Email</th>
                                            <th className="px-4 py-3">Strand</th>
                                            <th className="px-4 py-3">Section</th>
                                            <th className="px-4 py-3">Actions</th>
                                        </tr>
                                    )}
                                >
                                    {pagedStudents.map((student, index) => (
                                        <UserListCell
                                            key={student.id}
                                            user={student}
                                            number={(currentPage - 1) * pageSize + index + 1}
                                            selected={directory.selectedStudentIds.includes(student.id)}
                                            onToggleSelection={() => directory.toggleStudentSelection(student.id)}
                                            onLoadView={() => loadViewCard(student)}
                                            onEdit={() => loadEditCard(student)}
                                            onArchive={archived ? undefined : () => {
                                                setSelectedUser(student);
                                                setShowArchiveCard(true);
                                                setShowViewCard(false);
                                                setShowUpdateCard(false);
                                            }}
                                            onRestore={archived ? () => {
                                                setSelectedUser(student);
                                                setShowUnarchiveCard(true);
                                                setShowViewCard(false);
                                                setShowUpdateCard(false);
                                            } : undefined}
                                        />
                                    ))}
                                </ManagementTable>
                                <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
                                    <span>Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, visibleStudents.length)} of {visibleStudents.length}</span>
                                    <div className="flex gap-2">
                                        <button onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={currentPage === 1} className="rounded-md border border-slate-300 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40">Previous</button>
                                        <button onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={currentPage === pageCount} className="rounded-md border border-slate-300 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40">Next</button>
                                    </div>
                                </div>
                            </>
                        )
                    ) : visibleGroups.length === 0 ? (
                        <p className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                            {appliedSearch ? "No strands or sections match this search." : directory.selectedStrand ? "No sections are available for this strand." : "No student records are available."}
                        </p>
                    ) : (
                        <ManagementTable
                            minWidth="min-w-[560px]"
                            headers={(
                                <tr>
                                    <th className="w-12 px-4 py-3">
                                        <input
                                            type="checkbox"
                                            aria-label="Select all visible strands or sections"
                                            checked={allVisibleGroupsSelected}
                                            onChange={() => void setVisibleGroupsSelected(!allVisibleGroupsSelected)}
                                            className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                                        />
                                    </th>
                                    <th className="w-16 px-4 py-3">#</th>
                                    <th className="px-4 py-3"><button onClick={() => setSortAscending((current) => !current)} className="inline-flex items-center gap-1">{directory.selectedStrand ? "Section" : "Strand"} <ArrowUpDown size={13} /></button></th>
                                    <th className="px-4 py-3">Students</th>
                                    <th className="px-4 py-3">Actions</th>
                                </tr>
                            )}
                        >
                            {visibleGroups.map((group, index) => (
                                <tr
                                    key={group.name}
                                    tabIndex={0}
                                    onClick={() => void (directory.selectedStrand ? openSection(group.name) : openStrand(group.name))}
                                    onKeyDown={(event) => {
                                        if (event.target === event.currentTarget && event.key === "Enter") {
                                            void (directory.selectedStrand ? openSection(group.name) : openStrand(group.name));
                                        }
                                    }}
                                    className={`cursor-pointer align-middle transition-colors hover:bg-slate-100 ${getGroupSelection(group.name) ? "bg-slate-100" : ""}`}
                                >
                                    <td className="px-4 py-4" onClick={(event) => event.stopPropagation()}>
                                        <input
                                            type="checkbox"
                                            aria-label={`Select ${group.name}`}
                                            checked={getGroupSelection(group.name)}
                                            disabled={isBusy}
                                            onChange={(event) => void directory.setGroupSelected(
                                                directory.selectedStrand ?? group.name,
                                                directory.selectedStrand ? group.name : undefined,
                                                event.target.checked,
                                            ).catch(() => undefined)}
                                            className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                                        />
                                    </td>
                                    <td className="px-4 py-4 text-slate-500">{index + 1}</td>
                                    <td className="px-4 py-4 font-semibold text-slate-900">{group.name}</td>
                                    <td className="px-4 py-4 text-slate-700">{group.studentCount}</td>
                                    <td className="px-4 py-4"><span className="inline-flex items-center gap-1 font-medium text-slate-700">View <ChevronRight size={16} /></span></td>
                                </tr>
                            ))}
                        </ManagementTable>
                    )}
                </section>
            </main>

            {showArchiveCard && selectedUser && <ArchiveUserCard userId={selectedUser.id!} username={selectedUser.username!} onArchived={() => { setShowArchiveCard(false); void refreshDirectory(); }} setShowNotification={setShowNotification} onSetNotif={setNotification} onClose={() => setShowArchiveCard(false)} />}
            {showUnarchiveCard && selectedUser && <UnarchiveUserCard userId={selectedUser.id!} username={selectedUser.username!} onRestored={() => { setShowUnarchiveCard(false); void refreshDirectory(); }} setShowNotification={setShowNotification} onSetNotif={setNotification} onClose={() => setShowUnarchiveCard(false)} />}
            {showBulkActionCard && <StudentBulkActionCard
                action={archived ? "restore" : "archive"}
                count={directory.selectedStudentIds.length}
                isSubmitting={isBusy}
                error={directory.error}
                onConfirm={() => void confirmBulkAction()}
                onClose={() => {
                    if (!isBusy) {
                        setShowBulkActionCard(false);
                        directory.setError("");
                    }
                }}
            />}
            {showUpdateCard && selectedUser && <UpdateUserCard student={selectedUser} onUpdated={(updatedUser) => void updateNotification(updatedUser)} setShowNotification={setShowNotification} onSetNotif={setNotification} onClose={() => setShowUpdateCard(false)} />}
            {showAttendanceHistoryCard && selectedUser && <AttendanceHistoryCard student={selectedUser} onClose={() => setShowAttendanceHistoryCard(false)} />}
            {showViewCard && selectedUser && <ViewStudentCard student={selectedUser} onLoadHistory={() => loadAttendanceHistoryCard(selectedUser)} onUpdate={() => loadEditCard2(selectedUser)} onClose={() => { setShowViewCard(false); setShowAttendanceHistoryCard(false); }} />}
            {showNotification && <NotificationCard title={notification.title} message={notification.message} onClose={() => setShowNotification(false)} />}
        </div>
    );
};
