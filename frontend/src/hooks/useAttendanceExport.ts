import { useState } from "react";
import type { Attendance } from "../services/attendance";
import { formatPhtTime } from "../utils/eventSchedule";
import header from "../assets/header.jpg";

type ExportEvent = {
    eventName: string;
    eventLocation?: string;
    eventDate: string;
    eventStartTime?: string | null;
    eventEndTime?: string | null;
};

type ExportAction = "pdf" | "excel" | "copy" | null;

const columnsCNP = [
    "Event Name",
    "Location",
    "Date",
    "Start Time",
    "End Time",
    "Student Name",
    "Student ID",
    "LRN",
    "Strand",
    "Section",
    "Attendance Time",
    "Attendance Status",
];

const columns = [
    "Student Name",
    "Student ID",
    "LRN",
    "Strand",
    "Section",
    "Attendance Time",
    "Attendance Status",
];

const formatAttendanceTime = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? value
        : new Intl.DateTimeFormat("en-PH", {
            timeZone: "Asia/Manila",
            timeStyle: "short",
        }).format(date);
};

const formatEventDate = (value: string) => {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day).toLocaleDateString("en-PH", {
        year: "numeric",
        month: "short",
        day: "numeric",
    });
};

const exportRowsCNP = (event: ExportEvent, records: Attendance[]) => records.map((record) => [
    event.eventName,
    event.eventLocation ?? "",
    formatEventDate(event.eventDate),
    formatPhtTime(event.eventStartTime ?? null),
    formatPhtTime(event.eventEndTime ?? null),
    record.username ?? "",
    record.studentId ?? "",
    record.studentLRN ?? "",
    record.strand ?? "",
    record.section ?? "",
    formatAttendanceTime(record.attendedAt),
    record.isLate ? "Late" : "Present",
]);

const exportRows = (records: Attendance[]) => records.map((record) => [
    record.username ?? "",
    record.studentId ?? "",
    record.studentLRN ?? "",
    record.strand ?? "",
    record.section ?? "",
    formatAttendanceTime(record.attendedAt),
    record.isLate ? "Late" : "Present",
]);


const makeFileName = (eventName: string, extension: string) => {
    const safeName = eventName.trim().replace(/[<>:"/\\|?*\p{Cc}]/gu, "-").replace(/\s+/g, "-");
    return `attendance-${safeName || "records"}.${extension}`;
};

const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Unable to load header image."));
    img.src = src;
});

export const useAttendanceExport = () => {
    const [action, setAction] = useState<ExportAction>(null);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    const run = async (nextAction: Exclude<ExportAction, null>, exportEvent: ExportEvent, records: Attendance[]) => {
        setError("");
        setMessage("");
        setAction(nextAction);
        try {
            if (nextAction === "pdf") {
                const [{ jsPDF }, { default: autoTable }, headerImage] = await Promise.all([
                    import("jspdf"),
                    import("jspdf-autotable"),
                    loadImage(header),
                ]);
                const document = new jsPDF({ orientation: "portrait", unit: "mm", format: "letter" });
                const pageWidth = document.internal.pageSize.getWidth();
                const pageHeight = document.internal.pageSize.getHeight();
                const margin = 10;

                const headerWidth = 120;
                const headerHeight = (headerWidth * headerImage.naturalHeight) / headerImage.naturalWidth;
                const headerX = (pageWidth - headerWidth) / 2;
                const headerY = 4;
                const contentTop = headerY + headerHeight + 6;

                const drawHeader = () => document.addImage(headerImage, "JPEG", headerX, headerY, headerWidth, headerHeight);

                drawHeader();
                document.setFontSize(10);
                document.text(`Event: ${exportEvent.eventName}`, margin, contentTop);
                document.text(`Location: ${exportEvent.eventLocation ?? "—"}`, margin, contentTop + 6);
                document.text(`Date: ${formatEventDate(exportEvent.eventDate)}`, margin, contentTop + 12);
                document.text(`Time: ${formatPhtTime(exportEvent.eventStartTime ?? null)} – ${formatPhtTime(exportEvent.eventEndTime ?? null)}`, margin, contentTop + 18);

                autoTable(document, {
                    head: [["Student Name", "Student ID", "LRN", "Strand", "Section", "Attendance Time", "Status"]],
                    body: records.map((record) => [
                        record.username ?? "",
                        record.studentId ?? "",
                        record.studentLRN ?? "",
                        record.strand ?? "",
                        record.section ?? "",
                        formatAttendanceTime(record.attendedAt),
                        record.isLate ? "Late" : "Present",
                    ]),
                    startY: contentTop + 24,
                    styles: { fontSize: 7, cellPadding: 2.2, overflow: "linebreak" },
                    headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255] },
                    alternateRowStyles: { fillColor: [245, 247, 250] },
                    
                    margin: { top: headerY + headerHeight + 6, left: margin, right: margin, bottom: 14 },
                    didDrawPage: (data) => {
                        
                        if (data.pageNumber > 1) drawHeader();
                        document.setFontSize(8);
                        document.text(`Page ${data.pageNumber}`, pageWidth - margin, pageHeight - 7, { align: "right" });
                    },
                });
                document.save(makeFileName(exportEvent.eventName, "pdf"));
                setMessage("PDF downloaded.");
            } 
            else if (nextAction === "excel") {
                const XLSX = await import("@e965/xlsx");
                const worksheet = XLSX.utils.aoa_to_sheet([
                    [`Event: ${exportEvent.eventName}`],
                    [`Location: ${exportEvent.eventLocation ?? "—"}`],
                    [`Date: ${formatEventDate(exportEvent.eventDate)}`],
                    [`Time: ${formatPhtTime(exportEvent.eventStartTime ?? null)} – ${formatPhtTime(exportEvent.eventEndTime ?? null)}`],
                    [],
                    columns,
                    ...exportRows(records),
                ]);
                worksheet["!cols"] = [26, 22, 16, 16, 16, 26, 16, 16, 14, 14, 24, 18].map((wch) => ({ wch }));
                worksheet["!autofilter"] = { ref: `A7:L${Math.max(records.length + 7, 7)}` };
                const workbook = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(workbook, worksheet, "Attendance");
                XLSX.writeFile(workbook, makeFileName(exportEvent.eventName, "xlsx"));
                setMessage("Excel file downloaded.");
            } 
            else {
                if (!navigator.clipboard?.writeText) throw new Error("Clipboard access is unavailable in this browser.");
                const rows = exportRowsCNP(exportEvent, records);
                await navigator.clipboard.writeText([columnsCNP, ...rows].map((row) => row.map((cell) => String(cell).replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n"));
                setMessage(`${records.length} attendance record(s) copied.`);
            }
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Unable to export attendance records.");
        } finally {
            setAction(null);
        }
    };

    return {
        action,
        error,
        message,
        exportPdf: (event: ExportEvent, records: Attendance[]) => run("pdf", event, records),
        exportExcel: (event: ExportEvent, records: Attendance[]) => run("excel", event, records),
        copyRecords: (event: ExportEvent, records: Attendance[]) => run("copy", event, records),
    };
};