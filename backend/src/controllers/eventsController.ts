import type {Response} from "express";
import type {AuthenticatedRequest} from "../middlewares/authToken.ts";
import {db} from "../db/connections.ts";
import {events, eventLocations, users, attendance, attendanceOfficers, eventAttendanceOfficers, eventSpecification} from "../db/schema.ts";
import { eq, desc, and, or, ilike, inArray, gte, lt, sql, isNull } from "drizzle-orm";
import { z } from "zod";
import { isEventOngoing } from "../services/eventSchedule.ts";
import { assertOfficerAvailability, OfficerAvailabilityConflictError } from "../services/officerAvailability.ts";
import { saveEventSpecification } from "../services/eventSpecification.ts"; 


const DEFAULT_EVENT_LOCATIONS = ["Penthouse", "ICP Gym"];
const MAX_EVENTS_PER_LOCATION_DAY = 3;

type EventTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

class EventRequestError extends Error {
    readonly status: number;
    constructor(message: string, status: number) {
        super(message);
        this.status = status;
    }
}

const normalizeLocation = (value: string) => value.trim().replace(/\s+/g, " ");
const locationKey = (value: string) => normalizeLocation(value).toLocaleLowerCase("en-US");

const getManilaMinute = (now = new Date()) => {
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

const assertValidLateTime = (startTime: string, lateTime: string, endTime: string) => {
    const lateMinutes = timeInMinutes(lateTime);
    if (lateMinutes < timeInMinutes(startTime) || lateMinutes >= timeInMinutes(endTime)) {
        throw new EventRequestError("Late Time must be at or after the start time and before the end time.", 400);
    }
};

const getManilaDate = (now = new Date()) => getManilaMinute(now).slice(0, 10);
const getManilaTime = (now = new Date()) => getManilaMinute(now).slice(11);

const assertFutureSchedule = (eventDate: string, eventStartTime: string) => {
    if (`${eventDate}T${eventStartTime.slice(0, 5)}` <= getManilaMinute()) {
        throw new EventRequestError("Event date and start time must be in the future (Philippine time).", 400);
    }
};

const timeInMinutes = (time: string) => {
    const [hour = 0, minute = 0] = time.slice(0, 5).split(":").map(Number);
    return hour * 60 + minute;
};

const assertMinimumEventDuration = (startTime: string, endTime: string) => {
    if (timeInMinutes(endTime) - timeInMinutes(startTime) < 60) {
        throw new EventRequestError("An event must last at least 1 hour and end after its start time.", 400);
    }
};

const ensureEventLocation = async (tx: EventTransaction, value: string) => {
    const name = normalizeLocation(value);
    const defaultLocation = DEFAULT_EVENT_LOCATIONS.find((location) => locationKey(location) === locationKey(name));
    if (defaultLocation) return defaultLocation;

    const normalizedName = locationKey(name);
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('event-locations-list', 0))`);
    const [location] = await tx.insert(eventLocations).values({ name, normalizedName, isActive: true })
        .onConflictDoUpdate({
            target: eventLocations.normalizedName,
            set: { isActive: true, updatedAt: new Date() },
        })
        .returning({ name: eventLocations.name });
    if (!location) throw new Error("Unable to persist event location.");
    return location.name;
};

const syncEventOfficerAssignments = async (
    tx: EventTransaction,
    eventId: string,
    officerIds: string[],
    assignedBy: string,
) => {
    if (new Set(officerIds).size !== officerIds.length) {
        throw new EventRequestError("Officer IDs must be unique.", 400);
    }
    const activeOfficers = officerIds.length
        ? await tx.select({ id: attendanceOfficers.id }).from(attendanceOfficers)
            .where(and(inArray(attendanceOfficers.id, officerIds), eq(attendanceOfficers.isArchived, false)))
        : [];
    if (activeOfficers.length !== officerIds.length) {
        throw new EventRequestError("All assigned officers must be active accounts.", 400);
    }
    const [event] = await tx.select({
        eventDate: events.eventDate,
        eventStartTime: events.eventStartTime,
        eventEndTime: events.eventEndTime,
    }).from(events).where(eq(events.id, eventId));
    if (event) await assertOfficerAvailability(tx, officerIds, event, eventId);

    const assignments = await tx.select().from(eventAttendanceOfficers)
        .where(and(eq(eventAttendanceOfficers.eventId, eventId), eq(eventAttendanceOfficers.isActive, true)));
    const wanted = new Set(officerIds);
    const currentlyAssigned = new Set(assignments.map((assignment) => assignment.officerId));
    const now = new Date();
    for (const assignment of assignments) {
        if (!wanted.has(assignment.officerId)) {
            await tx.update(eventAttendanceOfficers)
                .set({ isActive: false, removedAt: now })
                .where(eq(eventAttendanceOfficers.id, assignment.id));
        }
    }
    for (const officerId of officerIds) {
        if (currentlyAssigned.has(officerId)) continue;
        await tx.insert(eventAttendanceOfficers).values({
            eventId, officerId, assignedBy, isActive: true, assignedAt: now, removedAt: null,
        });
    }
};

const lockEventSlot = async (tx: EventTransaction, location: string, eventDate: string) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`event-slot:${locationKey(location)}:${eventDate}`}, 0))`);
};

const assertSlotAvailable = async (
        tx: EventTransaction,
        location: string,
        eventDate: string,
        eventStartTime: string | null,
        eventEndTime: string | null,
        excludeId?: string,
    ) => {
    await lockEventSlot(tx, location, eventDate);
    const conditions = [
        sql`lower(regexp_replace(btrim(${events.eventLocation}), '[[:space:]]+', ' ', 'g')) = ${locationKey(location)}`,
        eq(events.eventDate, eventDate),
        eq(events.isArchived, false),
        ...(excludeId ? [sql`${events.id} <> ${excludeId}`] : []),
    ];
    const scheduledEvents = await tx.select({
        eventStartTime: events.eventStartTime,
        eventEndTime: events.eventEndTime,
        endedAt: events.endedAt,
    }).from(events).where(and(...conditions));
    if (scheduledEvents.length >= MAX_EVENTS_PER_LOCATION_DAY) {
        throw new EventRequestError("This location already has the maximum of 3 events scheduled for that day.", 409);
    }

    if (!eventStartTime || !eventEndTime) return;
    const requestedStart = timeInMinutes(eventStartTime);
    const requestedEnd = timeInMinutes(eventEndTime);
    const overlaps = scheduledEvents.some((scheduledEvent) => {
        if (!scheduledEvent.eventStartTime || !scheduledEvent.eventEndTime) return false;
        const scheduledStart = timeInMinutes(scheduledEvent.eventStartTime);
        const endedAtDate = scheduledEvent.endedAt ? getManilaDate(scheduledEvent.endedAt) : null;
        const scheduledEnd = endedAtDate && endedAtDate < eventDate
            ? 0
            : endedAtDate && endedAtDate > eventDate
                ? 24 * 60
                : scheduledEvent.endedAt
                    ? timeInMinutes(getManilaTime(scheduledEvent.endedAt))
                    : timeInMinutes(scheduledEvent.eventEndTime);
        return scheduledStart < requestedEnd && scheduledEnd > requestedStart;
    });
    if (overlaps) {
        throw new EventRequestError("Another event is already scheduled at this location during that time.", 409);
    }
};

const respondToEventError = (error: unknown, res: Response, fallback: string) => {
    if (error instanceof EventRequestError) {
        return res.status(error.status).json({ message: error.message });
    }
    if (error instanceof OfficerAvailabilityConflictError) {
        return res.status(409).json({ message: error.message, officerIds: error.officerIds });
    }
    console.error(fallback, error);
    return res.status(500).json({ message: fallback });
};

export const createEvent = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const { officerIds = [], specification, ...eventData } = req.body;
        const [newEvent] = await db.transaction(async (tx) => {
            const eventLocation = await ensureEventLocation(tx, eventData.eventLocation);
            const lateTime = eventData.lateTime ?? eventData.eventStartTime;
            assertFutureSchedule(eventData.eventDate, eventData.eventStartTime);
            assertMinimumEventDuration(eventData.eventStartTime, eventData.eventEndTime);
            assertValidLateTime(eventData.eventStartTime, lateTime, eventData.eventEndTime);
            await assertSlotAvailable(tx, eventLocation, eventData.eventDate, eventData.eventStartTime, eventData.eventEndTime);
            const [event] = await tx.insert(events).values({
                ...eventData,
                eventLocation,
                lateTime,
                createdBy: req.user!.id,
            }).returning();
            const savedSpecification = await saveEventSpecification(tx, event!.id, specification); // BAGO
            if (officerIds.length) await syncEventOfficerAssignments(tx, event!.id, officerIds, req.user!.id);
            return [{ ...event!, specification: savedSpecification }];
        });
        
        res.status(201).json({message: "Event created successfully", event: newEvent});
    }
    catch(e) {
        respondToEventError(e, res, "Error creating event");
    }
}


export const getAllEvents = async ( _req: AuthenticatedRequest, res: Response) => {
    try{
        const eventsList = await db.select({ 
                                            id: events.id,
                                            eventName: events.eventName, 
                                            eventDescription: events.eventDescription, 
                                            eventDate: events.eventDate, 
                                            eventStartTime: events.eventStartTime,
                                            lateTime: events.lateTime,
                                            eventEndTime: events.eventEndTime,
                                            endedAt: events.endedAt,
                                            eventLocation: events.eventLocation,
                                            createdAt: events.createdAt,
                                            updatedAt: events.updatedAt,
                                            isArchived: events.isArchived,
                                            creator: users.username}).
                                            from(events).
                                            innerJoin(users, eq(events.createdBy, users.id)).
                                            orderBy(desc(events.eventDate));
        
        if(eventsList.length === 0){
            console.error("No events found");
            return res.status(404).json({message: "No events found"});
        }
        
        res.status(200).json({message: "Events retrieved successfully", events: eventsList});
    }
    catch (e){
        console.error("Error fetching events:", e);
        res.status(500).json({message: "Error fetching events"});
    }
}

export const getEventById = async (req: AuthenticatedRequest, res: Response) => {
    try{
        const eventId = z.string().parse(req.params.id);
        const event = await db.select({ 
                                        id: events.id,
                                        eventName: events.eventName,
                                        eventDescription: events.eventDescription,
                                        eventDate: events.eventDate,
                                        eventStartTime: events.eventStartTime,
                                        lateTime: events.lateTime,
                                        eventEndTime: events.eventEndTime,
                                        endedAt: events.endedAt,
                                        eventLocation: events.eventLocation,
                                        createdAt: events.createdAt,
                                        updatedAt: events.updatedAt,
                                        isArchived: events.isArchived,
                                        creator: users.username}).from(events).
                                        innerJoin(users, and(eq(events.createdBy, users.id), eq(events.id, eventId)));
        
        if(event.length === 0){
            console.error("Event not found for event ID:", eventId);
            return res.status(404).json({message: "Event not found"});
        }
        
        const [specification] = await db.select().from(eventSpecification)
            .where(eq(eventSpecification.eventId, eventId)).limit(1);
        
        res.status(200).json({message: "Event retrieved successfully", event: { ...event[0], specification: specification ?? null }});
    }
    catch(e){
        if(e instanceof z.ZodError){
            console.error("Invalid event ID parameter:", e.issues);
            return res.status(400).json({message: "Invalid event ID parameter", errors: e.issues});
        }
        console.error("Error fetching event:", e);
        res.status(500).json({message: "Error fetching event"});
    }
};


const strandColumns = {
    ICT: eventSpecification.ict,
    HRCTO: eventSpecification.hrcto,
    GAS: eventSpecification.gas,
    HUMSS: eventSpecification.humss,
    ABM: eventSpecification.abm,
    STEM: eventSpecification.stem,
    AAD: eventSpecification.aad,
};

const listStudentEvents = async (req: AuthenticatedRequest, res: Response, isArchived: boolean) => {
    try {
        const studentId = String(req.params.studentId);
        const [student] = await db.select({ id: users.id, strand: users.studentStrand })
            .from(users).where(eq(users.studentId, studentId)).limit(1);

        if (!student) return res.status(404).json({ message: "Student not found." });
        if (!student.strand) return res.status(409).json({ message: "This student has no strand." });


        const studentEvents = await db.select({
            id: events.id,
            eventName: events.eventName,
            eventDescription: events.eventDescription,
            eventDate: events.eventDate,
            eventStartTime: events.eventStartTime,
            lateTime: events.lateTime,
            eventEndTime: events.eventEndTime,
            endedAt: events.endedAt,
            eventLocation: events.eventLocation,
            createdAt: events.createdAt,
            updatedAt: events.updatedAt,
            isArchived: events.isArchived,
            creator: users.username,
        }).from(events)
            .leftJoin(users, eq(events.createdBy, users.id))
            .leftJoin(eventSpecification, eq(eventSpecification.eventId, events.id))
            .where(and(
                eq(events.isArchived, isArchived),
                or(
                    isNull(eventSpecification.id),
                    eq(eventSpecification.institution, true),
                    eq(strandColumns[student.strand], true),
                ),
            ))
            .orderBy(desc(events.eventDate));

        return res.json({ events: studentEvents });
    } catch (error) {
        console.error("Error fetching student events:", error);
        return res.status(500).json({ message: "Error fetching student events" });
    }
};

export const getStudentEvents = (req: AuthenticatedRequest, res: Response) =>
    listStudentEvents(req, res, false);


export const searchEvents = async (req: AuthenticatedRequest, res: Response) => {
    try{
        const term = z.string().parse(req.query.search);
        
        const whereClause = term ? or(
            ilike(events.eventName, `%${term}%`)
        ) : undefined;
        
        const eventsList = await db.select({ eventName: events.eventName,
                                            eventDescription: events.eventDescription,
                                            eventDate: events.eventDate,
                                            eventStartTime: events.eventStartTime,
                                            lateTime: events.lateTime,
                                            eventEndTime: events.eventEndTime,
                                            endedAt: events.endedAt,
                                            eventLocation: events.eventLocation,
                                            createdAt: events.createdAt,
                                            updatedAt: events.updatedAt,
                                            id: events.id,
                                            isArchived: events.isArchived,
                                            creator: users.username }).
                                            from(events).
                                            leftJoin(users, eq(events.createdBy, users.id)).
                                            where(whereClause).
                                            orderBy(desc(events.eventDate));
        
        if(eventsList.length === 0){
            console.error("No events found matching the search query:", term);
            return res.status(404).json({message: "No events found matching the search query"});
        }
        
        res.status(200).json({message: "Events retrieved successfully", events: eventsList});
    }
    catch(e){
        if(e instanceof z.ZodError){
            console.error("Invalid search query:", e.issues);
            return res.status(400).json({message: "Invalid search query", errors: e.issues});
        }
        
        console.error("Error searching events:", e);
        res.status(500).json({message: "Error searching events"});
    }
}


export const updateEvent = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const eventId = z.string().parse(req.params.id);
        const { officerIds, specification, ...eventUpdates } = req.body; // BINAGO
        const [updatedEvent] = await db.transaction(async (tx) => {
            const [existingEvent] = await tx.select().from(events).where(eq(events.id, eventId)).for("update");
            if (!existingEvent) return [];

            const eventLocation = eventUpdates.eventLocation === undefined
                ? existingEvent.eventLocation
                : await ensureEventLocation(tx, eventUpdates.eventLocation);
            const eventDate = eventUpdates.eventDate ?? existingEvent.eventDate;
            const eventStartTime = eventUpdates.eventStartTime ?? existingEvent.eventStartTime;
            const eventEndTime = eventUpdates.eventEndTime ?? existingEvent.eventEndTime;
            const lateTime = eventUpdates.lateTime ?? existingEvent.lateTime ?? eventStartTime;
            const lateTimeChanged = eventUpdates.lateTime !== undefined
                && (eventUpdates.lateTime?.slice(0, 5) ?? null) !== (existingEvent.lateTime?.slice(0, 5) ?? null);
            const dateChanged = eventDate !== existingEvent.eventDate;
            const startTimeChanged = (eventStartTime?.slice(0, 5) ?? null) !== (existingEvent.eventStartTime?.slice(0, 5) ?? null);
            const endTimeChanged = (eventEndTime?.slice(0, 5) ?? null) !== (existingEvent.eventEndTime?.slice(0, 5) ?? null);
            const locationChanged = eventLocation !== existingEvent.eventLocation;
            const scheduleChanged =
                dateChanged || startTimeChanged || endTimeChanged || locationChanged;
            const ongoing = isEventOngoing(existingEvent);

            if (lateTimeChanged) {
                const [lateAttendance] = await tx.select({ id: attendance.id }).from(attendance)
                    .where(and(eq(attendance.eventId, eventId), eq(attendance.isLate, true))).limit(1);
                if (lateAttendance) {
                    throw new EventRequestError("Late Time cannot be changed after Late attendance records exist.", 409);
                }
            }

            if (eventStartTime && eventEndTime && lateTime) {
                assertValidLateTime(eventStartTime, lateTime, eventEndTime);
            }

            if (scheduleChanged) {
                if (existingEvent.endedAt) {
                    throw new EventRequestError("The schedule of an event that has already ended cannot be changed.", 409);
                }
                if (ongoing && (dateChanged || startTimeChanged || locationChanged)) {
                    throw new EventRequestError("While an event is ongoing, only its end time can be extended.", 409);
                }
                if (ongoing && endTimeChanged && eventEndTime && existingEvent.eventEndTime
                    && timeInMinutes(eventEndTime) <= timeInMinutes(existingEvent.eventEndTime)) {
                    throw new EventRequestError("An ongoing event's end time can only be extended.", 400);
                }
                if (!eventStartTime || !eventEndTime) {
                    throw new EventRequestError("Start and end times are required when changing an event schedule.", 400);
                }
                assertMinimumEventDuration(eventStartTime, eventEndTime);
                if (!ongoing) assertFutureSchedule(eventDate, eventStartTime);
                const officerIdsForSchedule = officerIds ?? (await tx.select({ officerId: eventAttendanceOfficers.officerId })
                    .from(eventAttendanceOfficers)
                    .where(and(eq(eventAttendanceOfficers.eventId, eventId), eq(eventAttendanceOfficers.isActive, true))))
                    .map(({ officerId }) => officerId);
                await assertOfficerAvailability(tx, officerIdsForSchedule, { eventDate, eventStartTime, eventEndTime }, eventId);
                await assertSlotAvailable(tx, eventLocation, eventDate, eventStartTime, eventEndTime, eventId);
            }

            const [updated] = await tx.update(events).set({
                ...eventUpdates,
                eventLocation,
                eventDate,
                eventStartTime,
                eventEndTime,
                ...(lateTime ? { lateTime } : {}),
                updatedAt: new Date(),
            }).where(eq(events.id, eventId)).returning();
            if (!updated) return [];
            
            if (specification !== undefined) await saveEventSpecification(tx, eventId, specification);
            if (officerIds !== undefined) await syncEventOfficerAssignments(tx, eventId, officerIds, req.user!.id);
            const [creator] = await tx.select({ username: users.username }).from(users).where(eq(users.id, updated.createdBy));
            return [{ ...updated, creator: creator?.username ?? "" }];
        });
        
        if(!updatedEvent){
            console.error("Event not found:", eventId);
            return res.status(404).json({message: "Event not found"});
        }
        
        res.status(200).json({message: "Event updated successfully", event: updatedEvent});
    }
    catch(e) {
        if(e instanceof z.ZodError){
            console.error("Invalid event update", e.issues)
            return res.status(400).json({message: "Invalid event update", error: e.issues})
        }
        respondToEventError(e, res, "Error updating event");
    }
}

export const endEventEarly = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const eventId = z.string().parse(req.params.id);
        const [endedEvent] = await db.transaction(async (tx) => {
            const [existingEvent] = await tx.select().from(events).where(eq(events.id, eventId)).for("update");
            if (!existingEvent) return [];
            if (!isEventOngoing(existingEvent)) {
                throw new EventRequestError("Only an ongoing event can be ended early.", 409);
            }

            const endedAt = new Date();
            const [updated] = await tx.update(events)
                .set({ endedAt, updatedAt: endedAt })
                .where(eq(events.id, eventId))
                .returning();
            if (!updated) return [];
            const [creator] = await tx.select({ username: users.username }).from(users).where(eq(users.id, updated.createdBy));
            return [{ ...updated, creator: creator?.username ?? "" }];
        });

        if (!endedEvent) return res.status(404).json({ message: "Event not found" });
        res.status(200).json({ message: "Event ended early successfully", event: endedEvent });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return res.status(400).json({ message: "Invalid event ID parameter", errors: error.issues });
        }
        respondToEventError(error, res, "Error ending event early");
    }
};

export const getEventMonths = async (_req: AuthenticatedRequest, res: Response) => {
    try {
        const months = await db.select({
            year: sql<number>`extract(year from ${events.eventDate})::int`,
            month: sql<number>`extract(month from ${events.eventDate})::int`,
            eventCount: sql<number>`count(*)::int`,
        }).from(events)
            .where(eq(events.isArchived, false))
            .groupBy(sql`extract(year from ${events.eventDate})`, sql`extract(month from ${events.eventDate})`)
            .orderBy(sql`extract(year from ${events.eventDate}) desc`, sql`extract(month from ${events.eventDate}) desc`);

        res.status(200).json({ months });
    } catch (error) {
        respondToEventError(error, res, "Error fetching event months");
    }
};

export const getArchivedEventMonths = async (_req: AuthenticatedRequest, res: Response) => {
    try {
        const months = await db.select({
            year: sql<number>`extract(year from ${events.eventDate})::int`,
            month: sql<number>`extract(month from ${events.eventDate})::int`,
            eventCount: sql<number>`count(*)::int`,
        }).from(events)
            .where(eq(events.isArchived, true))
            .groupBy(sql`extract(year from ${events.eventDate})`, sql`extract(month from ${events.eventDate})`)
            .orderBy(sql`extract(year from ${events.eventDate}) desc`, sql`extract(month from ${events.eventDate}) desc`);

        res.status(200).json({ months });
    } catch (error) {
        respondToEventError(error, res, "Error fetching archived event months");
    }
};

const searchEventsByArchiveStatus = async (
    req: AuthenticatedRequest,
    res: Response,
    isArchived: boolean,
) => {
    try {
        const term = z.string().trim().min(1).parse(req.query.search);
        const monthNumber = Number(term);
        const matchingMonth = Number.isInteger(monthNumber) && monthNumber >= 1 && monthNumber <= 12
            ? sql`extract(month from ${events.eventDate})::int = ${monthNumber}`
            : undefined;
        const matchingEvents = await db.select({
            id: events.id,
            eventName: events.eventName,
            eventDescription: events.eventDescription,
            eventDate: events.eventDate,
            eventStartTime: events.eventStartTime,
            lateTime: events.lateTime,
            eventEndTime: events.eventEndTime,
            endedAt: events.endedAt,
            eventLocation: events.eventLocation,
            createdAt: events.createdAt,
            updatedAt: events.updatedAt,
            isArchived: events.isArchived,
            creator: users.username,
        }).from(events)
            .leftJoin(users, eq(events.createdBy, users.id))
            .where(and(
                eq(events.isArchived, isArchived),
                or(
                    ilike(events.eventName, `%${term}%`),
                    ilike(sql`to_char(${events.eventDate}, 'FMMonth')`, `%${term}%`),
                    ilike(sql`extract(year from ${events.eventDate})::text`, `%${term}%`),
                    ...(matchingMonth ? [matchingMonth] : []),
                ),
            ))
            .orderBy(desc(events.eventDate));

        res.status(200).json({ events: matchingEvents });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return res.status(400).json({ message: "Invalid event search query", errors: error.issues });
        }
        respondToEventError(error, res, `Error searching ${isArchived ? "archived" : "active"} events`);
    }
};

export const searchActiveEvents = async (req: AuthenticatedRequest, res: Response) =>
    searchEventsByArchiveStatus(req, res, false);

export const searchArchivedEvents = async (req: AuthenticatedRequest, res: Response) =>
    searchEventsByArchiveStatus(req, res, true);

export const getEventsForMonth = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const year = Number(req.query.year);
        const month = Number(req.query.month);
        const startDate = `${year}-${String(month).padStart(2, "0")}-01`;
        const endDate = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
        const monthEvents = await db.select({
            id: events.id,
            eventName: events.eventName,
            eventDescription: events.eventDescription,
            eventDate: events.eventDate,
            eventStartTime: events.eventStartTime,
            lateTime: events.lateTime,
            eventEndTime: events.eventEndTime,
            endedAt: events.endedAt,
            eventLocation: events.eventLocation,
            createdAt: events.createdAt,
            updatedAt: events.updatedAt,
            isArchived: events.isArchived,
            creator: users.username,
        }).from(events)
            .innerJoin(users, eq(events.createdBy, users.id))
            .where(and(
                eq(events.isArchived, false),
                gte(events.eventDate, startDate),
                lt(events.eventDate, endDate),
            ))
            .orderBy(events.eventDate, events.eventStartTime);

        res.status(200).json({ events: monthEvents });
    } catch (error) {
        respondToEventError(error, res, "Error fetching events for month");
    }
};

export const getArchivedEventsForMonth = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const year = Number(req.query.year);
        const month = Number(req.query.month);
        const startDate = `${year}-${String(month).padStart(2, "0")}-01`;
        const endDate = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
        const monthEvents = await db.select({
            id: events.id,
            eventName: events.eventName,
            eventDescription: events.eventDescription,
            eventDate: events.eventDate,
            eventStartTime: events.eventStartTime,
            lateTime: events.lateTime,
            eventEndTime: events.eventEndTime,
            endedAt: events.endedAt,
            eventLocation: events.eventLocation,
            createdAt: events.createdAt,
            updatedAt: events.updatedAt,
            isArchived: events.isArchived,
            creator: users.username,
        }).from(events)
            .innerJoin(users, eq(events.createdBy, users.id))
            .where(and(
                eq(events.isArchived, true),
                gte(events.eventDate, startDate),
                lt(events.eventDate, endDate),
            ))
            .orderBy(events.eventDate, events.eventStartTime);

        res.status(200).json({ events: monthEvents });
    } catch (error) {
        respondToEventError(error, res, "Error fetching archived events for month");
    }
};

export const getEventLocations = async (_req: AuthenticatedRequest, res: Response) => {
    try {
        const customLocations = await db.select({
            id: eventLocations.id,
            name: eventLocations.name,
        }).from(eventLocations)
            .where(eq(eventLocations.isActive, true))
            .orderBy(eventLocations.name);
        const locations = [
            ...DEFAULT_EVENT_LOCATIONS.map((name) => ({ id: null, name, isDefault: true })),
            ...customLocations.map((location) => ({ ...location, isDefault: false })),
        ];
        res.status(200).json({ locations });
    } catch (error) {
        respondToEventError(error, res, "Error fetching event locations");
    }
};

export const deleteEventLocation = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const locationId = z.string().uuid().parse(req.params.id);
        const [deletedLocation] = await db.transaction(async (tx) => {
            await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('event-locations-list', 0))`);
            const [location] = await tx.select().from(eventLocations)
                .where(and(eq(eventLocations.id, locationId), eq(eventLocations.isActive, true)));
            if (!location) return [];

            return tx.update(eventLocations)
                .set({ isActive: false, updatedAt: new Date() })
                .where(eq(eventLocations.id, location.id))
                .returning({ id: eventLocations.id, name: eventLocations.name });
        });

        if (!deletedLocation) return res.status(404).json({ message: "Custom event location not found." });
        res.status(200).json({ message: "Event location deleted successfully", location: deletedLocation });
    } catch (error) {
        respondToEventError(error, res, "Error deleting event location");
    }
};

export const archiveEvents = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const eventIds = req.body.ids as string[];
        const result = await db.transaction(async (tx) => {
            const existingEvents = await tx.select({ id: events.id, isArchived: events.isArchived }).from(events)
                .where(inArray(events.id, eventIds));
            if (existingEvents.length !== new Set(eventIds).size) {
                throw new EventRequestError("One or more selected events no longer exist.", 404);
            }
            const activeEvents = existingEvents.filter((event) => !event.isArchived);
            const activeIds = activeEvents.map((event) => event.id);
            if (activeIds.length === 0) return [];

            await tx.update(attendance).set({ isArchivedByEvent: true })
                .where(inArray(attendance.eventId, activeIds));
            return tx.update(events).set({ isArchived: true, updatedAt: new Date() })
                .where(and(inArray(events.id, activeIds), eq(events.isArchived, false)))
                .returning({ id: events.id });
        });
        res.status(200).json({ message: "Events archived successfully", archivedCount: result.length });
    } catch (error) {
        respondToEventError(error, res, "Error archiving events");
    }
};

export const unarchiveEvents = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const eventIds = req.body.ids as string[];
        const restoredEvents = await db.transaction(async (tx) => {
            const existingEvents = await tx.select({
                id: events.id,
                isArchived: events.isArchived,
                eventLocation: events.eventLocation,
                eventDate: events.eventDate,
                eventStartTime: events.eventStartTime,
                eventEndTime: events.eventEndTime,
            }).from(events).where(inArray(events.id, eventIds));
            if (existingEvents.length !== new Set(eventIds).size) {
                throw new EventRequestError("One or more selected events no longer exist.", 404);
            }

            const archivedEvents = existingEvents
                .filter((event) => event.isArchived)
                .sort((left, right) =>
                    `${locationKey(left.eventLocation)}:${left.eventDate}:${left.eventStartTime ?? ""}`
                        .localeCompare(`${locationKey(right.eventLocation)}:${right.eventDate}:${right.eventStartTime ?? ""}`));
            const restoredIds: string[] = [];
            for (const event of archivedEvents) {
                await assertSlotAvailable(tx, event.eventLocation, event.eventDate, event.eventStartTime, event.eventEndTime, event.id);
                await tx.update(attendance).set({ isArchivedByEvent: false })
                    .where(eq(attendance.eventId, event.id));
                const [restored] = await tx.update(events)
                    .set({ isArchived: false, updatedAt: new Date() })
                    .where(and(eq(events.id, event.id), eq(events.isArchived, true)))
                    .returning({ id: events.id });
                if (restored) restoredIds.push(restored.id);
            }
            return restoredIds;
        });

        res.status(200).json({ message: "Events restored successfully", restoredCount: restoredEvents.length });
    } catch (error) {
        respondToEventError(error, res, "Error restoring events");
    }
};


export const unarchiveEvent = async (req: AuthenticatedRequest, res: Response) => {
    try{
        const eventId = z.string().parse(req.params.id);
        const [checkEvent] = await db.select().from(events).where(eq(events.id, eventId));
        
        if(!checkEvent) {
            console.error("Event not found:", eventId);
            return res.status(404).json({message: "Event not found"});
        }
        
        if(checkEvent?.isArchived === false){
            return res.status(400).json({message: "Event is not archived"});
        }
        
        const [unarchivedEvent] = await db.transaction(async (tx) => {
            await assertSlotAvailable(tx, checkEvent.eventLocation, checkEvent.eventDate, checkEvent.eventStartTime, checkEvent.eventEndTime, eventId);
            await tx.update(attendance).set({isArchivedByEvent: false}).where(eq(attendance.eventId, eventId)).returning();
            return await tx.update(events).set({isArchived: false}).where(eq(events.id, eventId)).returning();
        });
        
        res.status(200).json({message: "Event unarchived successfully", event: unarchivedEvent});
    }
    catch(e){
        if(e instanceof z.ZodError){
            console.error("Invalid event ID parameter:", e.issues);
            return res.status(400).json({message: "Invalid event ID parameter", errors: e.issues});
        }
        respondToEventError(e, res, "Error unarchiving event");
    }
}


export const archiveEvent = async (req: AuthenticatedRequest, res: Response) => {
    try{
        const eventId = z.string().parse(req.params.id);
        const checkEvent = await db.query.events.findFirst({
            where: eq(events.id, eventId)
        });
        
        if(!checkEvent) {
            console.error("Event not found:", eventId);
            return res.status(404).json({message: "Event not found"});
        }
        
        if(checkEvent?.isArchived){
            return res.status(400).json({message: "Event is already archived"});
        }
        
        const [archivedEvent] = await db.transaction(async (tx) => {
            await tx.update(attendance).set({isArchivedByEvent: true}).where(eq(attendance.eventId, eventId)).returning();
            return await tx.update(events).set({isArchived: true}).where(eq(events.id, eventId)).returning();
        });
        
        res.status(200).json({message: "Event archived successfully", event: archivedEvent});
    }
    catch(e){
        if(e instanceof z.ZodError){
            console.error("Invalid event ID parameter:", e.issues);
            return res.status(400).json({message: "Invalid event ID parameter", errors: e.issues});
        }
        
        console.error("Error occurred while archiving event:", e);
        res.status(500).json({message: "Error archiving event"});
    }
}