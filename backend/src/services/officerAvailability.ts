import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "../db/connections.ts";
import { eventAttendanceOfficers, events } from "../db/schema.ts";

type EventTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type OfficerSchedule = {
    eventDate: string;
    eventStartTime: string | null;
    eventEndTime: string | null;
};

export class OfficerAvailabilityConflictError extends Error {
    readonly officerIds: string[];
    constructor(officerIds: string[]) {
        super("One or more attendance officers already have an overlapping event assignment.");
        this.officerIds = officerIds;
    }
}

const scheduleKey = (date: string, time: string) => `${date}T${time.slice(0, 5)}`;

const overlaps = (left: OfficerSchedule, right: OfficerSchedule) => {
    if (!left.eventStartTime || !left.eventEndTime || !right.eventStartTime || !right.eventEndTime) return false;
    return scheduleKey(left.eventDate, left.eventStartTime) < scheduleKey(right.eventDate, right.eventEndTime)
        && scheduleKey(right.eventDate, right.eventStartTime) < scheduleKey(left.eventDate, left.eventEndTime);
};

export const getUnavailableOfficerIds = async (
    officerIds: string[],
    schedule: OfficerSchedule,
    excludeEventId?: string,
) => {
    if (officerIds.length === 0 || !schedule.eventStartTime || !schedule.eventEndTime) return new Set<string>();
    const assigned = await db.select({
        officerId: eventAttendanceOfficers.officerId,
        eventId: events.id,
        eventDate: events.eventDate,
        eventStartTime: events.eventStartTime,
        eventEndTime: events.eventEndTime,
    }).from(eventAttendanceOfficers)
        .innerJoin(events, eq(eventAttendanceOfficers.eventId, events.id))
        .where(and(
            inArray(eventAttendanceOfficers.officerId, officerIds),
            eq(eventAttendanceOfficers.isActive, true),
            eq(events.isArchived, false),
            excludeEventId ? ne(events.id, excludeEventId) : undefined,
        ));
    return new Set(assigned
        .filter((assignment) => overlaps(schedule, assignment))
        .map((assignment) => assignment.officerId));
};

export const assertOfficerAvailability = async (
    tx: EventTransaction,
    officerIds: string[],
    schedule: OfficerSchedule,
    eventId?: string,
) => {
    if (officerIds.length === 0 || !schedule.eventStartTime || !schedule.eventEndTime) return;
    const uniqueIds = [...new Set(officerIds)].sort();
    for (const officerId of uniqueIds) {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`officer-availability:${officerId}`}, 0))`);
    }
    const assigned = await tx.select({
        officerId: eventAttendanceOfficers.officerId,
        eventId: events.id,
        eventDate: events.eventDate,
        eventStartTime: events.eventStartTime,
        eventEndTime: events.eventEndTime,
    }).from(eventAttendanceOfficers)
        .innerJoin(events, eq(eventAttendanceOfficers.eventId, events.id))
        .where(and(
            inArray(eventAttendanceOfficers.officerId, uniqueIds),
            eq(eventAttendanceOfficers.isActive, true),
            eq(events.isArchived, false),
            eventId ? ne(events.id, eventId) : undefined,
        ));
    const conflicts = new Set(assigned
        .filter((assignment) => overlaps(schedule, assignment))
        .map((assignment) => assignment.officerId));
    if (conflicts.size) throw new OfficerAvailabilityConflictError([...conflicts]);
};
