import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Archive, ArchiveRestore, ArrowLeft, ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { SearchBar } from "../../../components/SearchBar";
import { ManagementTable } from "../../../components/tables/ManagementTable";
import { UserListCell } from "../../../components/ListCells/UserListCell";
import { UpdateUserCard } from "../../../components/cards/UpdateCards/UpdateUserCard";
import { AttendanceHistoryCard } from "../../../components/cards/ViewCards/ViewAttendanceHistoryCard";
import { ArchiveUserCard } from "../../../components/cards/ArchiveCards/ArchiveUserCard";
import { UnarchiveUserCard } from "../../../components/cards/UnarchiveCards/UnarchiveUserCard";
import { NotificationCard } from "../../../components/cards/NotificationCard";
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
    const [showNotification, setShowNotification] = useState(false);
    const [notification, setNotification] = useState({ title: "", message: "" });

    useEffect(() => {
        window.scrollTo({ top: 0, left: 0 });
        void directory.loadStrands().catch(() => undefined);
    }, [directory.loadStrands]);

    const visibleGroups = useMemo(() => {
        const groups = directory.selectedStrand ? directory.sections : directory.strands;
        const query = appliedSearch.toLocaleLowerCase();
        return groups
            .filter((group) => !query || group.name.toLocaleLowerCase().includes(query))
            .sort((left, right) => (sortAscending ? 1 : -1) * left.name.localeCompare(right.name));
    }, [appliedSearch, directory.sections, directory.selectedStrand, directory.strands, sortAscending]);

    const visibleStudents = useMemo(() => {
        const query = appliedSearch.toLocaleLowerCase();
        return directory.students
            .filter((student) => !query || [
                student.username,
                student.studentId,
                student.studentLRN,
                student.email,
                student.studentStrand,
                student.studentSection,
            ].some((value) => value?.toLocaleLowerCase().includes(query)))
            .sort((left, right) => (sortAscending ? 1 : -1) * (left.username ?? "").localeCompare(right.username ?? ""));
    }, [appliedSearch, directory.students, sortAscending]);

    const pageCount = Math.max(1, Math.ceil(visibleStudents.length / pageSize));
    const currentPage = Math.min(page, pageCount);
    const pagedStudents = visibleStudents.slice((currentPage - 1) * pageSize, currentPage * pageSize);
    const title = archived ? "Archived Students" : "Manage Students";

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
        } catch {
            // The directory hook exposes fetch errors to the page.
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
                            {archived ? <ArchiveRestore size={17} /> : <Archive size={17} />}
                            {archived ? "Active students" : "Archived students"}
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
                        placeholder={directory.selectedSection ? "Search students in this section..." : "Search strands or sections..."}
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

                {directory.error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{directory.error}</p>}

                <section className="mt-4">
                    {directory.isLoading ? (
                        <p className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Loading student records...</p>
                    ) : directory.selectedSection ? (
                        visibleStudents.length === 0 ? (
                            <p className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                                {appliedSearch ? "No students match this search." : "No students are in this section."}
                            </p>
                        ) : (
                            <>
                                <ManagementTable
                                    minWidth="min-w-[1100px]"
                                    headers={(
                                        <tr className="bg-blue-900 text-left text-sm font-semibold text-gray-100">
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
                                <tr className="bg-blue-900 text-left text-sm font-semibold text-gray-100">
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
                                        if (event.key === "Enter") void (directory.selectedStrand ? openSection(group.name) : openStrand(group.name));
                                    }}
                                    className="cursor-pointer align-middle transition-colors hover:bg-slate-100"
                                >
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
            {showUpdateCard && selectedUser && <UpdateUserCard student={selectedUser} onUpdated={(updatedUser) => void updateNotification(updatedUser)} setShowNotification={setShowNotification} onSetNotif={setNotification} onClose={() => setShowUpdateCard(false)} />}
            {showAttendanceHistoryCard && selectedUser && <AttendanceHistoryCard student={selectedUser} onClose={() => setShowAttendanceHistoryCard(false)} />}
            {showViewCard && selectedUser && <ViewStudentCard student={selectedUser} onLoadHistory={() => loadAttendanceHistoryCard(selectedUser)} onUpdate={() => loadEditCard2(selectedUser)} onClose={() => { setShowViewCard(false); setShowAttendanceHistoryCard(false); }} />}
            {showNotification && <NotificationCard title={notification.title} message={notification.message} onClose={() => setShowNotification(false)} />}
        </div>
    );
};
