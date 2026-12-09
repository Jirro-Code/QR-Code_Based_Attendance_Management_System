import { useEffect, useMemo, useState } from "react";
import { Html5Qrcode, type CameraDevice } from "html5-qrcode";
import { CalendarDays, ScanLine } from "lucide-react";
import { Navbar } from "../../components/Navbar";
import { Scanner } from "../../components/Scanner";
import { getOfficerEventAttendance, getOfficerSelf, type AttendanceOfficer, type OfficerAttendanceRecord, type OfficerEvent } from "../../services/officers";
import { logout } from "../../services/auth";

const formatDate = (date: string) => {
    const [year, month, day] = date.split("-").map(Number);
    return new Date(year, month - 1, day).toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" });
};

const formatTime = (time: string) => new Date(`1970-01-01T${time}`).toLocaleTimeString("en-PH", {
    timeZone: "UTC",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
});

export const OfficerDashboard = () => {
    const [officer, setOfficer] = useState<AttendanceOfficer | null>(null);
    const [events, setEvents] = useState<OfficerEvent[]>([]);
    const [selectedEventId, setSelectedEventId] = useState("");
    const [recordResult, setRecordResult] = useState<{ eventId: string; records: OfficerAttendanceRecord[] }>({ eventId: "", records: [] });
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState("");
    const [showScanner, setShowScanner] = useState(false);
    const [cameras, setCameras] = useState<CameraDevice[]>([]);

    useEffect(() => {
        let current = true;
        const refresh = async () => {
            try {
                const { officer: account, events: ongoingEvents } = await getOfficerSelf();
                if (!current) return;
                setOfficer(account);
                setEvents(ongoingEvents);
                setSelectedEventId((previous) => ongoingEvents.some((event) => event.id === previous)
                    ? previous
                    : ongoingEvents[0]?.id ?? "");
                setError("");
            } catch (cause) {
                if (current) setError(cause instanceof Error ? cause.message : "Unable to load officer dashboard.");
            } finally {
                if (current) setIsLoading(false);
            }
        };
        void refresh();
        const timer = window.setInterval(() => void refresh(), 30_000);
        return () => {
            current = false;
            window.clearInterval(timer);
        };
    }, []);

    const selectedEvent = useMemo(() => events.find((event) => event.id === selectedEventId), [events, selectedEventId]);
    const records = recordResult.eventId === selectedEventId ? recordResult.records : [];
    const isLoadingRecords = Boolean(selectedEventId) && recordResult.eventId !== selectedEventId;

    useEffect(() => {
        if (!selectedEventId) return;
        let current = true;
        getOfficerEventAttendance(selectedEventId)
            .then(({ records: eventRecords }) => {
                if (current) {
                    setRecordResult({ eventId: selectedEventId, records: eventRecords });
                    setError("");
                }
            })
            .catch((cause: unknown) => {
                if (current) {
                    setRecordResult({ eventId: selectedEventId, records: [] });
                    setError(cause instanceof Error ? cause.message : "Unable to load event attendance.");
                }
            });
        return () => { current = false; };
    }, [selectedEventId]);

    const openScanner = async () => {
        setError("");
        try {
            const devices = await Html5Qrcode.getCameras();
            if (!devices.length) {
                setError("No camera was found.");
                return;
            }
            setCameras(devices);
            setShowScanner(true);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Unable to access the camera. Please allow camera permission.");
        }
    };

    const refreshRecords = () => {
        if (!selectedEventId) return;
        getOfficerEventAttendance(selectedEventId)
            .then(({ records: eventRecords }) => setRecordResult({ eventId: selectedEventId, records: eventRecords }))
            .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Unable to refresh event attendance."));
    };

    const signOut = async () => {
        await logout("/officer-login");
    };

    return (
        <div className="min-h-screen bg-slate-100">
            <Navbar dashPath="/officer-dashboard" profilePath="/officer-dashboard" showProfile={false} trailingContent={<li><button onClick={() => void signOut()} className="rounded-lg px-2 py-1.5 text-sm font-semibold text-slate-700 hover:bg-gray-100 sm:px-3">Sign out</button></li>} />
            <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-slate-950">Attendance Officer</h1>
                    <p className="mt-2 text-slate-600">Welcome, <span className="font-semibold text-blue-900">{officer?.fullName ?? "Officer"}</span>. Access is limited to your assigned events.</p>
                </div>
                <p className="mt-5 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
                    Event access opens one hour before the scheduled start and closes at the event end, using Philippine Time.
                </p>
                {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
                {isLoading ? <p className="py-12 text-center text-sm text-slate-500">Loading assigned events...</p> : events.length === 0 ? (
                    <section className="mt-6 rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">There are no events currently available to your account.</section>
                ) : (
                    <div className="mt-6 grid gap-6 lg:grid-cols-[320px_1fr]">
                        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500">Ongoing assigned events</h2>
                            <div className="space-y-2">
                                {events.map((event) => <button key={event.id} onClick={() => setSelectedEventId(event.id)} className={`w-full rounded-lg border p-3 text-left transition ${selectedEventId === event.id ? "border-blue-300 bg-blue-50" : "border-slate-200 hover:bg-slate-50"}`}>
                                    <span className="flex items-start gap-2"><CalendarDays size={18} className="mt-0.5 shrink-0 text-blue-800" /><span className="min-w-0">
                                        <span className="block truncate font-semibold text-slate-900">{event.eventName}</span>
                                        <span className="mt-1 block text-xs text-slate-600">{formatDate(event.eventDate)}</span>
                                        <span className="block text-xs text-slate-500">{formatTime(event.eventStartTime)}–{formatTime(event.eventEndTime)} PHT</span>
                                    </span></span>
                                </button>)}
                            </div>
                        </section>
                        {selectedEvent && <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                                <div className="min-w-0">
                                    <p className="text-xs font-semibold uppercase tracking-wide text-blue-800">Selected event</p>
                                    <h2 className="mt-1 truncate text-xl font-bold text-slate-950">{selectedEvent.eventName}</h2>
                                    <p className="mt-1 text-sm text-slate-600">{selectedEvent.eventLocation} · {formatDate(selectedEvent.eventDate)}</p>
                                    <p className="mt-1 text-xs text-slate-500">Available {selectedEvent.accessStartsAt}–{selectedEvent.accessEndsAt} PHT</p>
                                </div>
                                <button onClick={() => void openScanner()} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"><ScanLine size={17} /> Scan student</button>
                            </div>
                            <div className="mt-6 overflow-hidden rounded-lg border border-slate-200">
                                <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
                                    <h3 className="text-sm font-semibold text-slate-800">Attendance records</h3>
                                </div>
                                {isLoadingRecords ? <p className="p-6 text-center text-sm text-slate-500">Loading attendance records...</p> : records.length === 0 ? <p className="p-6 text-center text-sm text-slate-500">No attendance records have been recorded for this event.</p> : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full min-w-150 text-left text-sm">
                                            <thead className="bg-white text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Strand / Section</th><th className="px-4 py-3">Time</th><th className="px-4 py-3">Status</th></tr></thead>
                                            <tbody className="divide-y divide-slate-100">{records.map((record) => <tr key={record.id}>
                                                <td className="px-4 py-3"><p className="font-medium text-slate-900">{record.username}</p><p className="text-xs text-slate-500">{record.studentId}</p></td>
                                                <td className="px-4 py-3 text-slate-700">{record.studentStrand ?? "—"} / {record.studentSection ?? "—"}</td>
                                                <td className="px-4 py-3 text-slate-600">{new Date(record.attendedAt).toLocaleString("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" })}</td>
                                                <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${record.isLate ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>{record.isLate ? "Late" : "Present"}</span></td>
                                            </tr>)}</tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        </section>}
                    </div>
                )}
            </main>
            {showScanner && selectedEvent && <Scanner mode="officer" onClose={() => setShowScanner(false)} onAttendanceMarked={refreshRecords} eventId={selectedEvent.id} cameras={cameras} />}
        </div>
    );
};
