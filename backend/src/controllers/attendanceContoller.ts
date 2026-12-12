import type {Response} from "express";
import type {AuthenticatedRequest} from "../middlewares/authToken.ts";
import {attendance, users, events, userStrandSchema} from "../db/schema.ts";
import {db} from "../db/connections.ts";
import { eq, desc, and, or, gte, lt, sql, inArray } from "drizzle-orm";
import { z } from "zod";
import { io } from "../index.ts";
import { isEventOngoing, isLateAttendance } from "../services/eventSchedule.ts";
import { isStrandAllowedForEvent } from "../services/eventSpecification.ts";



export const checkAttendance = async (req: AuthenticatedRequest, res: Response) => {
    try{
        const userId = z.uuid().parse(req.params.userId);
        const eventId = z.uuid().parse(req.params.eventId);
        
        const userExist = await db.query.users.findFirst({
            where: eq(users.id, userId)
        });
        
        if (!userExist) {
            return res.status(404).json({message: "User not found"});
        }
        
        const eventExist = await db.query.events.findFirst({
            where: eq(events.id, eventId)
        });
        
        if (!eventExist) {
            return res.status(404).json({message: "Event not found"});
        }

        if (!userExist.studentStrand) {
            return res.status(409).json({ message: "This student has no strand." });
        }
        if (!(await isStrandAllowedForEvent(eventId, userExist.studentStrand))) {
            return res.status(403).json({ message: "This event is not open to the student's strand." });
        }

        if (!isEventOngoing(eventExist)) {
            return res.status(409).json({ message: "Attendance can only be marked while the event is ongoing." });
        }
        
        const attendanceRecord = await db.query.attendance.findFirst({
            where: and(eq(attendance.userId, userId), eq(attendance.eventId, eventId))
        });
        
        
        if (!attendanceRecord) {
            return res.status(200).json({message: "Attendance not marked", canMark: true});
        }
        
        if (attendanceRecord.isArchived) {
            console.error("Attendance is archived:", attendanceRecord);
            return res.status(400).json({message: "Attendance already marked and archived"});
        }
        
        if (attendanceRecord.isArchivedByEvent) {
            console.error("Attendance is archived by event:", attendanceRecord);
            return res.status(400).json({message: "Attendance already marked and archived by event"});
        }
        
        if (attendanceRecord.isArchivedByStudent) {
            console.error("Attendance is archived by student:", attendanceRecord);
            return res.status(400).json({message: "Attendance already marked and archived by student"});
        }
        
        res.status(200).json({message: "Attendance already marked", canMark: false});
    }
    catch(e){
        if(e instanceof z.ZodError){
            console.error("Invalid user or event ID:", e.issues);
            return res.status(400).json({message: "Invalid user or event ID", errors: e.issues});
        }
        console.error("Error checking attendance:", e);
        res.status(500).json({message: "Error checking attendance"});
    }
}


export const markAttendance = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const { eventId, userId } = z.object({ eventId: z.uuid(), userId: z.uuid() }).parse(req.body);
        const studentExist = await db.query.users.findFirst({
            where: 
                eq(users.id, userId)
        });
        
        if (!studentExist) {
            return res.status(404).json({message: "Student not found"});
        }
        
        if (studentExist.role !== "user") {
            return res.status(400).json({message: "User is not a student"});
        }
        
        if (studentExist.isArchived) {
            return res.status(400).json({message: "Student is archived"});
        }
        
        const eventExist = await db.query.events.findFirst({
            where:
                eq(events.id, eventId)
        });
        
        if (!eventExist) {
            return res.status(404).json({message: "Event not found"});
        }
        if (!studentExist.studentStrand) {
            return res.status(409).json({ message: "This student has no strand." });
        }
        if (!(await isStrandAllowedForEvent(eventId, studentExist.studentStrand))) {
            return res.status(403).json({ message: "This event is not open to the student's strand." });
        }
        
        const attendedAt = new Date();
        if (!isEventOngoing(eventExist, attendedAt)) {
            return res.status(409).json({ message: "Attendance can only be marked while the event is ongoing." });
        }
        const [newAttendance] = await db.insert(attendance).values({
            eventId,
            userId,
            attendedAt,
            isLate: isLateAttendance(eventExist, attendedAt),
        }).onConflictDoNothing().returning();
        if (!newAttendance) return res.status(409).json({ message: "Attendance already marked for this user and event." });
        
        
        io.to(`userId-${userId}`).emit("attendance:marked", {
            message: `New attendance recorded for ${eventExist.eventName}.`,
            eventId,
            eventName: eventExist.eventName,
            attendance: newAttendance,
        });
        
        res.status(201).json({message: "Attendance marked successfully", attendance: newAttendance});
    }
    catch(e){
        if (e instanceof z.ZodError) return res.status(400).json({ message: "Invalid attendance data." });
        console.error("Error marking attendance:", e);
        res.status(500).json({message: "Error marking attendance"});
    }
}



const queryValues = (value: unknown) => value === undefined ? [] : Array.isArray(value) ? value : [value];

const getAttendanceFilterCondition = (query: Record<string, unknown>) => {
    const strands = z.array(userStrandSchema).parse(query.strand === undefined ? [] : queryValues(query.strand));
    const sectionPairs = z.array(z.string().regex(/^(ICT|HRCTO|GAS|HUMSS|ABM|STEM|AAD)\|12-\d+$/))
        .parse(query.strandSection === undefined ? [] : queryValues(query.strandSection))
        .map((value) => {
            const [strand, section] = value.split("|");
            return { strand: userStrandSchema.parse(strand), section: z.string().parse(section) };
        });
    const legacySection = z.string().optional().parse(query.section);
    if (legacySection) {
        const scopedStrands = [...new Set([...strands, ...sectionPairs.map(({ strand }) => strand)])];
        return scopedStrands.length
            ? or(...scopedStrands.map((strand) => and(eq(users.studentStrand, strand), eq(users.studentSection, legacySection))))
            : eq(users.studentSection, legacySection);
    }

    const scopedStrands = [...new Set([...strands, ...sectionPairs.map(({ strand }) => strand)])];
    if (scopedStrands.length === 0) return undefined;
    return or(...scopedStrands.map((strand) => {
        const sections = sectionPairs.filter((pair) => pair.strand === strand).map((pair) => pair.section);
        return sections.length
            ? and(eq(users.studentStrand, strand), inArray(users.studentSection, sections))
            : eq(users.studentStrand, strand);
    }));
};

const activeAttendanceCondition = and(
    eq(attendance.isArchived, false),
    eq(attendance.isArchivedByEvent, false),
    eq(attendance.isArchivedByStudent, false),
    eq(events.isArchived, false),
);

const archivedAttendanceCondition = or(
    eq(attendance.isArchivedByEvent, true),
    eq(attendance.isArchivedByStudent, true),
    eq(attendance.isArchived, true),
);

export const getAllEventWithAttendance = async (_req: AuthenticatedRequest, res: Response) => {
    try {
        const eventRows = await db.select({
            id: events.id,
            eventName: events.eventName,
            eventDescription: events.eventDescription,
            eventDate: events.eventDate,
            eventStartTime: events.eventStartTime,
            eventEndTime: events.eventEndTime,
            lateTime: events.lateTime,
            endedAt: events.endedAt,
            eventLocation: events.eventLocation,
            isArchived: events.isArchived,
            attendanceCount: sql<number>`count(${attendance.id})::int`,
        }).from(attendance)
            .innerJoin(events, eq(attendance.eventId, events.id))
            .where(activeAttendanceCondition)
            .groupBy(events.id)
            .orderBy(desc(events.eventDate), desc(events.eventStartTime));
        return res.status(200).json({ message: "Attendance fetched successfully", events: eventRows });
    } 
    catch (e) {
        console.error("Error fetching attendance:", e);
        res.status(500).json({ message: "Error fetching attendance" });
    }
};



export const getAllArchivedEventWithAttendance = async (_req: AuthenticatedRequest, res: Response) => {
    try {
        const eventRows = await db.select({
            id: events.id,
            eventName: events.eventName,
            eventDescription: events.eventDescription,
            eventDate: events.eventDate,
            eventStartTime: events.eventStartTime,
            eventEndTime: events.eventEndTime,
            lateTime: events.lateTime,
            endedAt: events.endedAt,
            eventLocation: events.eventLocation,
            isArchived: events.isArchived,
            attendanceCount: sql<number>`count(${attendance.id})::int`,
        }).from(attendance)
            .innerJoin(events, eq(attendance.eventId, events.id))
            .where(archivedAttendanceCondition)
            .groupBy(events.id)
            .orderBy(desc(events.eventDate), desc(events.eventStartTime));
        return res.status(200).json({ message: "Archived events attendance fetched successfully", events: eventRows });
    } catch (e) {
        console.error("Error fetching archived events attendance:", e);
        res.status(500).json({ message: "Error fetching events archived attendance" });
    }
};

export const getAttendanceMonths = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const rosterFilter = getAttendanceFilterCondition(req.query);
        
        const rows = await db.select({
            eventId: attendance.eventId,
            eventDate: events.eventDate,
        }).from(attendance)
            .innerJoin(events, eq(attendance.eventId, events.id))
            .innerJoin(users, eq(users.id, attendance.userId))
            .where(and(activeAttendanceCondition, rosterFilter));
        const grouped = new Map<string, { eventIds: Set<string>; attendanceCount: number }>();
        
        for (const row of rows) {
            const key = row.eventDate.slice(0, 7);
            const entry = grouped.get(key) ?? { eventIds: new Set<string>(), attendanceCount: 0 };
            entry.eventIds.add(row.eventId);
            entry.attendanceCount += 1;
            grouped.set(key, entry);
        }
        
        return res.status(200).json({
            months: [...grouped.entries()].map(([key, value]) => {
                const parts = key.split("-").map(Number);
                const year = Number(parts[0]);
                const month = Number(parts[1]);
                return { year, month, eventCount: value.eventIds.size, attendanceCount: value.attendanceCount };
            }).sort((left, right) => right.year - left.year || right.month - left.month),
        });
    } catch (error) {
        console.error("Error retrieving attendance months:", error);
        return res.status(500).json({ message: "Unable to retrieve attendance months." });
    }
};

export const getAttendanceEventsForMonth = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const year = z.coerce.number().int().min(2000).max(9999).parse(req.query.year);
        const month = z.coerce.number().int().min(1).max(12).parse(req.query.month);
        const rosterFilter = getAttendanceFilterCondition(req.query);
        const start = `${year}-${String(month).padStart(2, "0")}-01`;
        const endDate = new Date(Date.UTC(year, month, 1));
        const end = `${endDate.getUTCFullYear()}-${String(endDate.getUTCMonth() + 1).padStart(2, "0")}-01`;
        const eventsWithCounts = await db.select({
            id: events.id,
            eventName: events.eventName,
            eventDescription: events.eventDescription,
            eventDate: events.eventDate,
            eventStartTime: events.eventStartTime,
            eventEndTime: events.eventEndTime,
            lateTime: events.lateTime,
            endedAt: events.endedAt,
            eventLocation: events.eventLocation,
            isArchived: events.isArchived,
            attendanceCount: sql<number>`count(${attendance.id})::int`,
        }).from(events)
            .innerJoin(attendance, eq(attendance.eventId, events.id))
            .innerJoin(users, eq(users.id, attendance.userId))
            .where(and(
                activeAttendanceCondition,
                gte(events.eventDate, start),
                lt(events.eventDate, end),
                rosterFilter,
            ))
            .groupBy(events.id)
            .orderBy(desc(events.eventDate), desc(events.eventStartTime));
        return res.status(200).json({ events: eventsWithCounts });
    } catch (error) {
        if (error instanceof z.ZodError) return res.status(400).json({ message: "Invalid month or year." });
        console.error("Error retrieving attendance events:", error);
        return res.status(500).json({ message: "Unable to retrieve attendance events." });
    }
};



export const getUserAttendance = async (req: AuthenticatedRequest, res: Response) => {
    try{
        const userId = req.user!.role === "admin" ? z.uuid().parse(req.params.id) : req.user!.id;
        
        const user = await db.query.attendance.findMany({
            where: eq(attendance.userId, userId),
            orderBy: desc(attendance.attendedAt)
        })
        
        if (!user) {
            return res.status(404).json({message: "Attendance not found for this user"});
        }
        
        res.status(200).json({message: "Attendance fetched successfully", attendance: user});
    }
    catch(e){
        if(e instanceof z.ZodError){
            console.error("Invalid user ID:", e.issues);
            return res.status(400).json({message: "Invalid user ID", errors: e.issues});
        }
        
        console.error("Error fetching attendance by ID:", e);
        res.status(500).json({message: "Error fetching attendance by ID"});
    }
}



export const getAttendanceByEventId = async (req: AuthenticatedRequest, res: Response) => {
    try{
        const eventId = z.uuid().parse(req.params.id);
        const attendances = await 
            db.select({
                id: attendance.id, 
                userId: attendance.userId, 
                eventId: attendance.eventId,
                strand: users.studentStrand,
                section: users.studentSection,
                username: users.username,
                studentId: users.studentId,
                studentLRN: users.studentLRN,
                isLate: attendance.isLate, 
                attendedAt: attendance.attendedAt,
                isArchived: attendance.isArchived,
                isArchivedByEvent: attendance.isArchivedByEvent,
                isArchivedByStudent: attendance.isArchivedByStudent,
            }).
            from(attendance).
            innerJoin(users, eq(attendance.userId, users.id)).
            where(eq(attendance.eventId, eventId));
        
        if (attendances.length === 0) {
            return res.status(404).json({message: "Attendance not found for this event"});
        }
        
        res.status(200).json({message: "Attendance fetched successfully", attendance: attendances});
    }
    catch(e){
        if(e instanceof z.ZodError){
            console.error("Invalid event ID:", e.issues);
            return res.status(400).json({message: "Invalid event ID", errors: e.issues});
        }
        
        console.error("Error fetching attendance by ID:", e);
        res.status(500).json({message: "Error fetching attendance by ID"});
    }
}



export const getEventWithAttendanceByStrandAndSection = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const archived = req.query.archived === "true";
        const rosterFilter = getAttendanceFilterCondition(req.query);
        const statusFilter = archived ? archivedAttendanceCondition : activeAttendanceCondition;
        const eventsWithAttendance = await db.select({
                id: events.id,
                eventName: events.eventName,
                eventDescription: events.eventDescription,
                eventDate: events.eventDate,
                eventStartTime: events.eventStartTime,
                eventEndTime: events.eventEndTime,
                lateTime: events.lateTime,
                endedAt: events.endedAt,
                eventLocation: events.eventLocation,
                isArchived: events.isArchived,
                attendanceCount: sql<number>`count(${attendance.id})::int`,
            })
            .from(events)
            .innerJoin(attendance, eq(attendance.eventId, events.id))
            .innerJoin(users, eq(users.id, attendance.userId))
            .where(and(statusFilter, rosterFilter))
            .groupBy(events.id)
            .orderBy(desc(events.eventDate), desc(events.eventStartTime));
        return res.status(200).json({ message: "Events fetched successfully", events: eventsWithAttendance });
    }
    catch (e) {
        if (e instanceof z.ZodError) {
            console.error("Invalid group parameters:", e.issues);
            return res.status(400).json({ message: "Invalid group parameters", errors: e.issues });
        }
        res.status(500).json({ message: "Error fetching events by group", error: e });
    }
};


export const updateAttendance = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const attendanceId = z.uuid().parse(req.params.id);
        const isLate = z.boolean().parse(req.body.isLate);
        
        const [updatedAttendance] = await db.update(attendance).set({ isLate }).where(eq(attendance.id, attendanceId)).returning();
        
        if (!updatedAttendance) {
            console.error("Attendance not found:", attendanceId);
            return res.status(404).json({ message: "Attendance not found" });
        }
        
        res.status(200).json({ message: "Attendance updated successfully", attendance: updatedAttendance });
    }
    catch (e) {
        if (e instanceof z.ZodError) {
            console.error("Invalid attendance update", e.issues);
            return res.status(400).json({ message: "Invalid attendance update", error: e.issues });
        }
        
        console.error("Error updating attendance:", e);
        res.status(500).json({ message: "Error updating attendance" });
    }
}

export const archiveAttendancesBulk = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const ids = z.array(z.uuid()).min(1).refine((value) => new Set(value).size === value.length).parse(req.body.ids);
        const archived = await db.update(attendance).set({ isArchived: true })
            .where(and(
                inArray(attendance.id, ids),
                eq(attendance.isArchived, false),
                eq(attendance.isArchivedByStudent, false),
                eq(attendance.isArchivedByEvent, false),
            )).returning({ id: attendance.id });
        return res.status(200).json({ archivedCount: archived.length });
    } catch (error) {
        if (error instanceof z.ZodError) return res.status(400).json({ message: "Invalid attendance record selection." });
        console.error("Error bulk archiving attendance:", error);
        return res.status(500).json({ message: "Unable to archive selected attendance records." });
    }
};

export const updateAttendancesBulk = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const { ids, isLate } = z.object({
            ids: z.array(z.uuid()).min(1).refine((value) => new Set(value).size === value.length),
            isLate: z.boolean(),
        }).parse(req.body);
        const updated = await db.update(attendance).set({ isLate })
            .where(and(
                inArray(attendance.id, ids),
                eq(attendance.isArchived, false),
                eq(attendance.isArchivedByStudent, false),
                eq(attendance.isArchivedByEvent, false),
            )).returning({ id: attendance.id });
        return res.status(200).json({ updatedCount: updated.length });
    } catch (error) {
        if (error instanceof z.ZodError) return res.status(400).json({ message: "Invalid attendance update." });
        console.error("Error bulk updating attendance:", error);
        return res.status(500).json({ message: "Unable to update selected attendance records." });
    }
};


export const unarchiveAttendance = async (req: AuthenticatedRequest, res: Response) => {
    try{
        const attendanceId = z.uuid().parse(req.params.id);
        
        const checkAttendance = await db.query.attendance.findFirst({
            where: eq(attendance.id, attendanceId)
        });
        
        if(!checkAttendance) {
            console.error("Attendance not found", attendanceId);
            return res.status(404).json({message: "Attendance not found"});
        }
        
        const isEventArchived = checkAttendance?.isArchivedByEvent ?? false;
        
        if (isEventArchived) {
            return res.status(400).json({message: "Cannot unarchive attendance because the event is archived"});
        }
        
        const isUserArchived = checkAttendance?.isArchivedByStudent ?? false;
        
        if (isUserArchived) {
            return res.status(400).json({message: "Cannot unarchive attendance because the user is archived"});
        }
        
        const isAttendanceArchived = checkAttendance?.isArchived ?? false;
        
        if (!isAttendanceArchived) {
            return res.status(400).json({message: "Attendance is not archived"});
        }
        
        const [unarchivedAttendance] = await db.update(attendance).set({ isArchived: false }).where(eq(attendance.id, attendanceId)).returning();
        
        res.status(200).json({message: "User attendance unarchived successfully", user: unarchivedAttendance})
    }
    catch(e){
        if(e instanceof z.ZodError){
            console.error("Invalid user id", e);
            return res.status(400).json({message: "Invalid user id",error: e.issues})
        }
        
        console.error("Error archiving attendance:", e);
        res.status(500).json({message: "Error archiving attendance"})
    }
}


export const archiveAttendance = async (req: AuthenticatedRequest, res: Response) => {
    try{
        const attendanceId = z.uuid().parse(req.params.id);
        
        const checkAttendance = await db.query.attendance.findFirst({
            where: eq(attendance.id, attendanceId)
        });
        
        if(!checkAttendance) {
            console.error("Attendance not found", attendanceId);
            return res.status(404).json({message: "Attendance not found"})
        }
        
        if(checkAttendance?.isArchived){
            return res.status(400).json({message: "Attendance is already archived"});
        }
        
        const [archivedAttendance] = await db.update(attendance).set({ isArchived: true }).where(eq(attendance.id, attendanceId)).returning();
        
        res.status(200).json({message: "User attendance archived successfully", user: archivedAttendance})
    }
    catch(e){
        if(e instanceof z.ZodError){
            console.error("Invalid user id", e);
            return res.status(400).json({message: "Invalid user id",error: e.issues})
        }
        
        console.error("Error archiving attendance:", e);
        res.status(500).json({message: "Error archiving attendance"})
    }
}