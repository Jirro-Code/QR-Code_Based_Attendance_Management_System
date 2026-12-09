import { and, eq } from "drizzle-orm";
import { db } from "../db/connections.ts";
import { eventAttendanceOfficers, events } from "../db/schema.ts";
import { getEventStatus } from "./eventSchedule.ts";

const PHT_OFFSET_MS = 8 * 60 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;

export type OfficerEventSchedule = {
    id: string;
    eventName: string;
    eventDate: string;
    eventStartTime: string | null;
    eventEndTime: string | null;
    lateTime: string | null;
    eventLocation: string;
    endedAt: Date | null;
    isArchived: boolean;
};

export type OfficerAccessibleEvent = OfficerEventSchedule & {
    accessStartsAt: Date;
    accessEndsAt: Date;
};

const getPhtTimestamp = (date: string, time: string) => {
    const [year = Number.NaN, month = Number.NaN, day = Number.NaN] = date.split("-").map(Number);
    const [hour = Number.NaN, minute = Number.NaN, second = 0] = time.split(":").map(Number);
    if (![year, month, day, hour, minute, second].every(Number.isFinite)) return Number.NaN;
    return Date.UTC(year, month - 1, day, hour, minute, second) - PHT_OFFSET_MS;
};

export const getEventOfficerAccess = (event: OfficerEventSchedule, now = new Date()) => {
    if (event.isArchived || !event.eventStartTime || !event.eventEndTime) return null;
    const eventStart = getPhtTimestamp(event.eventDate, event.eventStartTime);
    const scheduledEnd = getPhtTimestamp(event.eventDate, event.eventEndTime);
    const accessStart = eventStart - ONE_HOUR_MS;
    const accessEnd = event.endedAt ? Math.min(scheduledEnd, event.endedAt.getTime()) : scheduledEnd;
    if (!Number.isFinite(accessStart) || !Number.isFinite(accessEnd) || accessEnd <= accessStart) return null;

    return {
        accessStartsAt: new Date(accessStart),
        accessEndsAt: new Date(accessEnd),
        isAccessible: now.getTime() >= accessStart && now.getTime() < accessEnd,
    };
};

export const getOfficerEventAccessState = (
    assignedEvents: OfficerEventSchedule[],
    now = new Date(),
) => {
    const accessibleEvents: OfficerAccessibleEvent[] = [];
    const upcomingAccessTimes: number[] = [];
    for (const event of assignedEvents) {
        const access = getEventOfficerAccess(event, now);
        if (!access) continue;
        if (access.isAccessible) {
            accessibleEvents.push({ ...event, accessStartsAt: access.accessStartsAt, accessEndsAt: access.accessEndsAt });
        } else if (access.accessStartsAt.getTime() > now.getTime()) {
            upcomingAccessTimes.push(access.accessStartsAt.getTime());
        }
    }

    return {
        accessibleEvents,
        nextAccessAt: upcomingAccessTimes.length ? new Date(Math.min(...upcomingAccessTimes)) : null,
    };
};

export const getAssignedOfficerEvents = async (officerId: string): Promise<OfficerEventSchedule[]> => {
    const assignments = await db.select({
        id: events.id,
        eventName: events.eventName,
        eventDate: events.eventDate,
        eventStartTime: events.eventStartTime,
        eventEndTime: events.eventEndTime,
        lateTime: events.lateTime,
        eventLocation: events.eventLocation,
        endedAt: events.endedAt,
        isArchived: events.isArchived,
    }).from(eventAttendanceOfficers)
        .innerJoin(events, eq(eventAttendanceOfficers.eventId, events.id))
        .where(and(
            eq(eventAttendanceOfficers.officerId, officerId),
            eq(eventAttendanceOfficers.isActive, true),
        ));
    return assignments;
};

export const getOngoingOfficerEvents = (events: OfficerAccessibleEvent[], now = new Date()) =>
    events.filter((event) => getEventStatus(event, now) === "Ongoing");

export const formatOfficerAccessTime = (date: Date) => date.toLocaleString("en-PH", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
});
