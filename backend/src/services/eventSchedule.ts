import type { events } from "../db/schema.ts";

type EventSchedule = Pick<typeof events.$inferSelect, "eventDate" | "eventStartTime" | "eventEndTime" | "endedAt" | "isArchived" | "lateTime">;

const getPhtMinute = (now = new Date()) => {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    }).formatToParts(now);
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
    return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
};

export type EventStatus = "Upcoming" | "Ongoing" | "Completed";

export const getEventStatus = (event: EventSchedule, now = new Date()): EventStatus => {
    if (event.endedAt) return "Completed";
    if (!event.eventStartTime || !event.eventEndTime) return "Upcoming";
    const current = getPhtMinute(now);
    if (current < `${event.eventDate}T${event.eventStartTime.slice(0, 5)}`) return "Upcoming";
    if (!event.isArchived && current < `${event.eventDate}T${event.eventEndTime.slice(0, 5)}`) return "Ongoing";
    return "Completed";
};

export const isEventOngoing = (event: EventSchedule, now = new Date()) => getEventStatus(event, now) === "Ongoing";

export const isLateAttendance = (event: EventSchedule, attendedAt = new Date()) => {
    const lateTime = event.lateTime ?? event.eventStartTime;
    if (!lateTime) return false;
    return getPhtMinute(attendedAt) >= `${event.eventDate}T${lateTime.slice(0, 5)}`;
};
