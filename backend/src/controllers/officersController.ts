import type { Request, Response } from "express";
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db } from "../db/connections.ts";
import { attendance, attendanceOfficers, eventAttendanceOfficers, events, officerPasswordResetOTP, users } from "../db/schema.ts";
import type { AuthenticatedRequest, OfficerAuthenticatedRequest } from "../middlewares/authToken.ts";
import { comparePassword, hashPassword } from "../utils/password.ts";
import { generateToken } from "../utils/jwt.ts";
import { isValidEmployeeId } from "../services/officerValidation.ts";
import { formatOfficerAccessTime, getAssignedOfficerEvents, getOfficerEventAccessState, getOngoingOfficerEvents } from "../services/officerAccess.ts";
import { isEventOngoing, isLateAttendance } from "../services/eventSchedule.ts";
import { assertOfficerAvailability, getUnavailableOfficerIds, OfficerAvailabilityConflictError } from "../services/officerAvailability.ts";
import { prepareDeviceRequest, recordSecurityAttempt } from "../services/deviceSecurity.ts";
import { env } from "../../env.ts";
import ms from "ms";
import { z } from "zod";
import { generateProfilePictureSASUrl } from "../services/azureBlob.ts";
import { io } from "../index.ts";
import { sendOfficerAccountCreatedEmail, sendOfficerEventAssignedEmail } from "../services/email.ts";
import { isStrandAllowedForEvent } from "../services/eventSpecification.ts";

const isProduction = process.env.NODE_ENV === "production";
const officerCookieOptions = {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" as const : "lax" as const,
    path: "/",
    maxAge: ms(env.JWT_EXPIRES_IN as ms.StringValue),
};

const asPublicOfficer = <T extends { password: string }>(officer: T) => {
    const { password: _password, ...publicOfficer } = officer;
    return publicOfficer;
};

const isUniqueViolation = (error: unknown) => {
    let current = error;
    for (let depth = 0; depth < 4 && typeof current === "object" && current !== null; depth += 1) {
        if ("code" in current && current.code === "23505") return true;
        current = "cause" in current ? current.cause : null;
    }
    return false;
};

const hasOfficerEmailConflict = async (
    tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
    email: string,
    exceptOfficerId?: string,
) => {
    const normalizedEmail = email.trim().toLowerCase();
    const [[user], [officer]] = await Promise.all([
        tx.select({ id: users.id }).from(users)
            .where(eq(sql`lower(${users.email})`, normalizedEmail)).limit(1),
        tx.select({ id: attendanceOfficers.id }).from(attendanceOfficers)
            .where(and(
                eq(sql`lower(${attendanceOfficers.email})`, normalizedEmail),
                exceptOfficerId ? sql`${attendanceOfficers.id} <> ${exceptOfficerId}` : undefined,
            )).limit(1),
    ]);
    return Boolean(user || officer);
};

export const loginAttendanceOfficer = async (req: Request, res: Response) => {
    try {
        const deviceId = await prepareDeviceRequest(req, res);
        const employeeId = String(req.body.employeeId).trim().toUpperCase();
        const officer = await db.query.attendanceOfficers.findFirst({
            where: eq(attendanceOfficers.employeeId, employeeId),
        });
        
        
        if (!officer) {            
            return res.status(401).json({ message: "Employee ID not found." });
        }
        
        const now = new Date();
        if (officer.loginLockedUntil && officer.loginLockedUntil > now) {
            return res.status(423).json({
                message: "Too many incorrect login attempts. Please try again later.",
                lockedUntil: officer.loginLockedUntil.toISOString(),
            });
        }
        
        if (!(await comparePassword(req.body.password, officer.password))) {
            const attempts = officer.loginLastFailedAt && now.getTime() - officer.loginLastFailedAt.getTime() < 4 * 24 * 60 * 60 * 1000
                ? officer.loginFailedAttempts + 1
                : 1;
            const lockMinutes = new Map([
                [5, 3], [8, 5], [11, 10], [14, 15], [17, 30], [20, 60], [23, 180], [26, 1440], [29, 4320],
            ]).get(attempts) ?? 0;
            const lockedUntil = lockMinutes ? new Date(now.getTime() + lockMinutes * 60 * 1000) : null;
            await db.update(attendanceOfficers).set({
                loginFailedAttempts: attempts,
                loginLastFailedAt: now,
                loginLockedUntil: lockedUntil,
            }).where(eq(attendanceOfficers.id, officer.id));
            await recordSecurityAttempt({
                deviceId,
                ipAddress: req.ip ?? req.socket.remoteAddress ?? null,
                action: "login",
                result: lockedUntil ? "blocked" : "failure",
            });
            return res.status(lockedUntil ? 423 : 401).json({
                message: lockedUntil ? `Too many incorrect login attempts. Try again in ${lockMinutes} minutes.` : "Invalid Password.",
                ...(lockedUntil ? { lockedUntil: lockedUntil.toISOString() } : {}),
            });
        }
        if (officer.isArchived) {
            return res.status(403).json({ message: "This officer account is archived. Please contact the administrator." });
        }

        const assignedEvents = await getAssignedOfficerEvents(officer.id);
        const access = getOfficerEventAccessState(assignedEvents);
        if (access.accessibleEvents.length === 0) {
            const nextAccess = access.nextAccessAt
                ? ` Your next access begins ${formatOfficerAccessTime(access.nextAccessAt)}.`
                : "You currently have no assigned events.";
            return res.status(403).json({
                message: `${nextAccess}`,
                nextAccessAt: access.nextAccessAt?.toISOString() ?? null,
            });
        }

        const token = await generateToken({
            id: officer.id,
            username: officer.username,
            email: officer.email,
            role: "officer",
            isActive: true,
        });
        res.cookie("token", token, officerCookieOptions);
        
        await db.update(attendanceOfficers).set({
            loginFailedAttempts: 0,
            loginLockedUntil: null,
            loginLastFailedAt: null,
        }).where(eq(attendanceOfficers.id, officer.id));
        
        await recordSecurityAttempt({
            deviceId,
            ipAddress: req.ip ?? req.socket.remoteAddress ?? null,
            action: "login",
            result: "success",
        });

        return res.status(200).json({ message: "Login successful", officer: asPublicOfficer(officer) });
    } catch (error) {
        console.error("Error logging in attendance officer:", error);
        return res.status(500).json({ message: "Unable to log in attendance officer." });
    }
};

export const getOfficerSelf = async (req: OfficerAuthenticatedRequest, res: Response) => {
    if (!req.officer || !req.accessibleEvents) {
        return res.status(401).json({ message: "Officer authentication is required." });
    }
    return res.status(200).json({
        officer: asPublicOfficer(req.officer),
        events: getOngoingOfficerEvents(req.accessibleEvents).map((event) => ({
            ...event,
            accessStartsAt: formatOfficerAccessTime(event.accessStartsAt),
            accessEndsAt: formatOfficerAccessTime(event.accessEndsAt),
        })),
    });
};

export const getOfficerManagementList = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const archived = req.query.archived === "true";
        const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
        const conditions = [eq(attendanceOfficers.isArchived, archived)];
        if (search) {
            conditions.push(or(
                ilike(attendanceOfficers.username, `%${search}%`),
                ilike(attendanceOfficers.email, `%${search}%`),
                ilike(attendanceOfficers.employeeId, `%${search}%`),
            )!);
        }
        const officers = await db.select().from(attendanceOfficers)
            .where(and(...conditions))
            .orderBy(desc(attendanceOfficers.updatedAt));
        const counts = officers.length
            ? await db.select({
                officerId: eventAttendanceOfficers.officerId,
                count: sql<number>`count(*)::int`,
            }).from(eventAttendanceOfficers)
                .where(and(
                    eq(eventAttendanceOfficers.isActive, true),
                    inArray(eventAttendanceOfficers.officerId, officers.map(({ id }) => id)),
                ))
                .groupBy(eventAttendanceOfficers.officerId)
            : [];
        const countByOfficer = new Map(counts.map(({ officerId, count }) => [officerId, count]));
        return res.status(200).json({
            officers: officers.map((officer) => ({
                ...asPublicOfficer(officer),
                assignedEventCount: countByOfficer.get(officer.id) ?? 0,
            })),
        });
    } catch (error) {
        console.error("Error retrieving officer accounts:", error);
        return res.status(500).json({ message: "Unable to retrieve officer accounts." });
    }
};

export const getAvailableOfficerCandidates = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
        const officers = await db.select().from(attendanceOfficers).where(and(
            eq(attendanceOfficers.isArchived, false),
            search ? or(
                ilike(attendanceOfficers.username, `%${search}%`),
                ilike(attendanceOfficers.email, `%${search}%`),
                ilike(attendanceOfficers.employeeId, `%${search}%`),
            ) : undefined,
        )).orderBy(desc(attendanceOfficers.updatedAt));
        const eventDate = typeof req.query.eventDate === "string" ? req.query.eventDate : "";
        const eventStartTime = typeof req.query.eventStartTime === "string" ? req.query.eventStartTime : "";
        const eventEndTime = typeof req.query.eventEndTime === "string" ? req.query.eventEndTime : "";
        if (eventDate && eventStartTime && eventEndTime) {
            const unavailableIds = await getUnavailableOfficerIds(officers.map(({ id }) => id), {
                eventDate,
                eventStartTime,
                eventEndTime,
            }, typeof req.query.eventId === "string" ? req.query.eventId : undefined);
            return res.status(200).json({ officers: officers.filter(({ id }) => !unavailableIds.has(id)).map(asPublicOfficer) });
        }
        return res.status(200).json({ officers: officers.map(asPublicOfficer) });
    } catch (error) {
        console.error("Error retrieving available officers:", error);
        return res.status(500).json({ message: "Unable to retrieve available attendance officers." });
    }
};

export const createAttendanceOfficer = async (req: Request, res: Response) => {
    try {
        const { username, firstName, middleName, lastName, email, password, employeeId } = req.body;
        if (!isValidEmployeeId(employeeId)) {
            return res.status(400).json({ message: "Employee ID must use ICPSMB-YYYY-NNNN with a year from 2014 through the current Philippine year." });
        }
        const normalizedEmail = email.trim().toLowerCase();
        
        const [officer] = await db.transaction(async (tx) => {
            await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`application:${normalizedEmail}`})::bigint)`);
            if (await hasOfficerEmailConflict(tx, normalizedEmail)) throw new Error("OFFICER_EMAIL_CONFLICT");
            return tx.insert(attendanceOfficers).values({
                username: username.trim(),
                firstName: firstName.trim(),
                middleName: middleName?.trim() || null,
                lastName: lastName.trim(),
                email: normalizedEmail,
                password: await hashPassword(password.trim()),
                employeeId,
            }).returning();
        });
        let notificationStatus: "sent" | "failed" = "sent";
        let notificationError: string | undefined;
        try {
            const result = await sendOfficerAccountCreatedEmail(officer!.email, officer!.username, officer!.employeeId, password.trim());
            if (result.rejected.some((recipient) => recipient.toLowerCase() === officer!.email.toLowerCase())) {
                throw new Error("The email provider rejected the officer address.");
            }
        } 
        catch (error) {
            notificationStatus = "failed";
            notificationError = error instanceof Error ? error.message : "Officer notification email failed.";
            console.error(`Unable to send officer account notification for ${officer!.id}:`, error);
        }
        
        return res.status(201).json({
            message: "Attendance officer created.",
            officer: asPublicOfficer(officer!),
            notificationStatus,
            notificationError,
        });
    } 
    catch (error) {
        if (error instanceof Error && error.message === "OFFICER_EMAIL_CONFLICT") {
            return res.status(409).json({ message: "This email address is already associated with an account or application." });
        }
        if (isUniqueViolation(error)) return res.status(409).json({ message: "An officer already uses this email or Employee ID." });
        console.error("Error creating attendance officer:", error);
        return res.status(500).json({ message: "Unable to create attendance officer." });
    }
};

export const updateAttendanceOfficer = async (req: Request, res: Response) => {
    try {
        const id = z.uuid().parse(req.params.id);
        const { username, firstName, middleName, lastName, email, password, employeeId } = req.body;
        if (employeeId !== undefined && !isValidEmployeeId(employeeId)) {
            return res.status(400).json({ message: "Employee ID must use ICPSMB-YYYY-NNNN with a year from 2014 through the current Philippine year." });
        }
        const updates: Partial<typeof attendanceOfficers.$inferInsert> = { updatedAt: new Date() };
        if (username !== undefined) updates.username = username;
        if (firstName !== undefined) updates.firstName = firstName;
        if (middleName !== undefined) updates.middleName = middleName;
        if (lastName !== undefined) updates.lastName = lastName;
        if (email !== undefined) updates.email = email.trim().toLowerCase();
        if (employeeId !== undefined) updates.employeeId = employeeId;
        if (password !== undefined) updates.password = await hashPassword(password);
        const [officer] = await db.transaction(async (tx) => {
            const existing = await tx.query.attendanceOfficers.findFirst({ where: eq(attendanceOfficers.id, id) });
            if (!existing) return [];
            const normalizedEmail = updates.email?.trim().toLowerCase();
            if (normalizedEmail && normalizedEmail !== existing.email.toLowerCase()) {
                await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`application:${normalizedEmail}`})::bigint)`);
                if (await hasOfficerEmailConflict(tx, normalizedEmail, id)) throw new Error("OFFICER_EMAIL_CONFLICT");
                await tx.delete(officerPasswordResetOTP)
                    .where(eq(officerPasswordResetOTP.officerId, existing.id));
                updates.email = normalizedEmail;
            }
            return tx.update(attendanceOfficers)
                .set(updates)
                .where(eq(attendanceOfficers.id, id))
                .returning();
        });
        if (!officer) return res.status(404).json({ message: "Attendance officer not found." });
        return res.status(200).json({ message: "Attendance officer updated.", officer: asPublicOfficer(officer) });
    } catch (error) {
        if (error instanceof Error && error.message === "OFFICER_EMAIL_CONFLICT") {
            return res.status(409).json({ message: "This email address is already associated with an account or application." });
        }
        if (isUniqueViolation(error)) return res.status(409).json({ message: "An officer already uses this email or Employee ID." });
        console.error("Error updating attendance officer:", error);
        return res.status(500).json({ message: "Unable to update attendance officer." });
    }
};

const changeOfficerArchiveState = async (req: Request, res: Response, archived: boolean) => {
    try {
        const ids = z.array(z.uuid()).min(1).refine((value) => new Set(value).size === value.length).parse(req.body.ids);
        const now = new Date();
        const result = await db.transaction(async (tx) => {
            const matching = await tx.select({ id: attendanceOfficers.id })
                .from(attendanceOfficers)
                .where(and(inArray(attendanceOfficers.id, ids), eq(attendanceOfficers.isArchived, !archived)));
            if (matching.length !== ids.length) return false;

            await tx.update(attendanceOfficers)
                .set({ isArchived: archived, updatedAt: now })
                .where(inArray(attendanceOfficers.id, ids));
            if (archived) {
                await tx.update(eventAttendanceOfficers)
                    .set({ isActive: false, removedAt: now })
                    .where(and(inArray(eventAttendanceOfficers.officerId, ids), eq(eventAttendanceOfficers.isActive, true)));
            }
            return true;
        });
        if (!result) return res.status(409).json({ message: "One or more selected officers are missing or have already changed archive status." });
        return res.status(200).json({ message: archived ? "Attendance officers archived." : "Attendance officers restored." });
    } catch (error) {
        console.error("Error changing officer archive status:", error);
        return res.status(500).json({ message: "Unable to update attendance officer archive status." });
    }
};

export const archiveAttendanceOfficers = (req: Request, res: Response) => changeOfficerArchiveState(req, res, true);
export const restoreAttendanceOfficers = (req: Request, res: Response) => changeOfficerArchiveState(req, res, false);

export const getEventOfficerAssignments = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const eventId = z.uuid().parse(req.params.eventId);
        const event = await db.query.events.findFirst({ where: eq(events.id, eventId) });
        if (!event) return res.status(404).json({ message: "Event not found." });
        const assignments = await db.select({
            id: attendanceOfficers.id,
            username: attendanceOfficers.username,
            email: attendanceOfficers.email,
            employeeId: attendanceOfficers.employeeId,
            assignedAt: eventAttendanceOfficers.assignedAt,
        }).from(eventAttendanceOfficers)
            .innerJoin(attendanceOfficers, eq(eventAttendanceOfficers.officerId, attendanceOfficers.id))
            .where(and(
                eq(eventAttendanceOfficers.eventId, eventId),
                eq(eventAttendanceOfficers.isActive, true),
            ));
        return res.status(200).json({ assignments });
    } catch (error) {
        console.error("Error retrieving event officer assignments:", error);
        return res.status(500).json({ message: "Unable to retrieve event officer assignments." });
    }
};

export const updateEventOfficerAssignments = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const eventId = z.uuid().parse(req.params.eventId);
        const officerIds = z.array(z.uuid()).refine((value) => new Set(value).size === value.length).parse(req.body.officerIds);
        const event = await db.query.events.findFirst({
            where: and(eq(events.id, eventId), eq(events.isArchived, false)),
            columns: { id: true },
        });
        if (!event) return res.status(404).json({ message: "Active event not found." });
        const activeOfficers = officerIds.length
            ? await db.select({ id: attendanceOfficers.id }).from(attendanceOfficers)
                .where(and(inArray(attendanceOfficers.id, officerIds), eq(attendanceOfficers.isArchived, false)))
            : [];
        if (activeOfficers.length !== officerIds.length) {
            return res.status(400).json({ message: "All assigned officers must be active accounts." });
        }

        const { eventSchedule, newOfficerIds } = await db.transaction(async (tx) => {
            const [eventSchedule] = await tx.select({
                eventName: events.eventName,
                eventDate: events.eventDate,
                eventStartTime: events.eventStartTime,
                eventEndTime: events.eventEndTime,
            }).from(events).where(eq(events.id, eventId)).for("update");
            if (!eventSchedule) throw new Error("ACTIVE_EVENT_NOT_FOUND");
            await assertOfficerAvailability(tx, officerIds, eventSchedule, eventId);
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
            const newOfficerIds: string[] = [];
            for (const officerId of officerIds) {
                if (currentlyAssigned.has(officerId)) continue;
                await tx.insert(eventAttendanceOfficers).values({
                    eventId,
                    officerId,
                    assignedBy: req.user?.id,
                    isActive: true,
                    assignedAt: now,
                    removedAt: null,
                });
                newOfficerIds.push(officerId);
            }
            return { eventSchedule, newOfficerIds };
        });

        if (newOfficerIds.length) {
            const newOfficers = await db.select({
                id: attendanceOfficers.id,
                username: attendanceOfficers.username,
                email: attendanceOfficers.email,
            }).from(attendanceOfficers).where(inArray(attendanceOfficers.id, newOfficerIds));

            const results = await Promise.allSettled(
                newOfficers.map((officer) =>
                    sendOfficerEventAssignedEmail(officer.email, officer.username, eventSchedule),
                ),
            );
            results.forEach((result, index) => {
                if (result.status === "rejected") {
                    console.error(`Unable to send event assignment email to officer ${newOfficers[index]!.id}:`, result.reason);
                }
            });
        }

        return getEventOfficerAssignments(req, res);
    } catch (error) {
        if (error instanceof OfficerAvailabilityConflictError) {
            return res.status(409).json({ message: error.message, officerIds: error.officerIds });
        }
        if (error instanceof Error && error.message === "ACTIVE_EVENT_NOT_FOUND") return res.status(404).json({ message: "Active event not found." });
        console.error("Error updating event officer assignments:", error);
        return res.status(500).json({ message: "Unable to update event officer assignments." });
    }
};

const requireOfficerEvent = (req: OfficerAuthenticatedRequest, eventId: string) => {
    const event = req.accessibleEvents?.find((assignedEvent) => assignedEvent.id === eventId);
    return event && isEventOngoing(event) ? event : null;
};

export const getOfficerEvents = (req: OfficerAuthenticatedRequest, res: Response) => {
    return res.status(200).json({ events: getOngoingOfficerEvents(req.accessibleEvents ?? []) });
};

export const getOfficerStudent = async (req: OfficerAuthenticatedRequest, res: Response) => {
    try {
        const studentId = z.uuid().parse(req.params.id);
        const eventId = z.uuid().parse(req.query.eventId);
        if (!requireOfficerEvent(req, eventId)) return res.status(403).json({ message: "This event is not currently assigned to you." });
        const [student] = await db.select({
            id: users.id,
            username: users.username,
            studentId: users.studentId,
            studentStrand: users.studentStrand,
            studentSection: users.studentSection,
            profilePictureUrl: users.profilePictureUrl,
            isArchived: users.isArchived,
        }).from(users).where(and(
            eq(users.id, studentId),
            eq(users.role, "user"),
            eq(users.isArchived, false),
        )).limit(1);
        if (!student) return res.status(404).json({ message: "Active student not found." });
        if (!student.studentStrand) return res.status(409).json({ message: "This student has no strand." });
        if (!(await isStrandAllowedForEvent(eventId, student.studentStrand))) {
            return res.status(403).json({ message: "This event is not open to the student's strand." });
        }
        return res.status(200).json({
            student: {
                ...student,
                profilePictureUrl: student.profilePictureUrl
                    ? generateProfilePictureSASUrl(student.profilePictureUrl)
                    : null,
            },
        });
    } catch (error) {
        if (error instanceof z.ZodError) return res.status(400).json({ message: "Invalid student or event ID." });
        console.error("Error retrieving scanned student:", error);
        return res.status(500).json({ message: "Unable to retrieve student." });
    }
};

export const checkOfficerAttendance = async (req: OfficerAuthenticatedRequest, res: Response) => {
    try {
        const eventId = z.uuid().parse(req.params.eventId);
        const userId = z.uuid().parse(req.params.userId);
        if (!requireOfficerEvent(req, eventId)) return res.status(403).json({ message: "This event is not currently assigned to you." });
        const student = await db.query.users.findFirst({
            where: and(eq(users.id, userId), eq(users.role, "user"), eq(users.isArchived, false)),
            columns: { id: true, studentStrand: true },
        });
        if (!student) return res.status(404).json({ message: "Active student not found." });
        if (!student.studentStrand) return res.status(409).json({ message: "This student has no strand." });
        if (!(await isStrandAllowedForEvent(eventId, student.studentStrand))) {
            return res.status(403).json({ message: "This event is not open to the student's strand." });
        }
        const record = await db.query.attendance.findFirst({
            where: and(eq(attendance.eventId, eventId), eq(attendance.userId, userId)),
            columns: { id: true, isArchived: true, isArchivedByStudent: true, isArchivedByEvent: true },
        });
        return res.status(200).json({ canMark: !record, alreadyMarked: Boolean(record) });
    } catch (error) {
        if (error instanceof z.ZodError) return res.status(400).json({ message: "Invalid student or event ID." });
        console.error("Error checking officer attendance:", error);
        return res.status(500).json({ message: "Unable to check attendance." });
    }
};

export const markOfficerAttendance = async (req: OfficerAuthenticatedRequest, res: Response) => {
    try {
        const { eventId, userId } = z.object({
            eventId: z.uuid(),
            userId: z.uuid(),
        }).parse(req.body);
        const event = requireOfficerEvent(req, eventId);
        if (!event) return res.status(403).json({ message: "This event is not currently assigned to you." });
        if (!isEventOngoing(event)) return res.status(409).json({ message: "Attendance can only be marked while the event is ongoing." });
        const student = await db.query.users.findFirst({
            where: and(eq(users.id, userId), eq(users.role, "user"), eq(users.isArchived, false)),
            columns: { id: true, studentStrand: true },
        });
        if (!student) return res.status(404).json({ message: "Active student not found." });
        if (!student.studentStrand) return res.status(409).json({ message: "This student has no strand." });
        if (!(await isStrandAllowedForEvent(eventId, student.studentStrand))) {
            return res.status(403).json({ message: "This event is not open to the student's strand." });
        }
        const attendedAt = new Date();
        const [record] = await db.insert(attendance).values({
            eventId,
            userId,
            attendedAt,
            isLate: isLateAttendance(event, attendedAt),
        }).onConflictDoNothing().returning();
        if (!record) return res.status(409).json({ message: "Attendance is already marked for this student and event." });
        io.to(`userId-${userId}`).emit("attendance:marked", {
            message: `New attendance recorded for ${event.eventName}.`,
            eventId,
            eventName: event.eventName,
            attendance: record,
        });
        return res.status(201).json({ message: "Attendance marked successfully.", attendance: record });
    } catch (error) {
        if (isUniqueViolation(error)) return res.status(409).json({ message: "Attendance is already marked for this student and event." });
        if (error instanceof z.ZodError) return res.status(400).json({ message: "Invalid attendance data." });
        console.error("Error marking officer attendance:", error);
        return res.status(500).json({ message: "Unable to mark attendance." });
    }
};

export const getOfficerEventAttendance = async (req: OfficerAuthenticatedRequest, res: Response) => {
    try {
        const eventId = z.uuid().parse(req.params.eventId);
        if (!requireOfficerEvent(req, eventId)) return res.status(403).json({ message: "This event is not currently assigned to you." });
        const records = await db.select({
            id: attendance.id,
            userId: attendance.userId,
            username: users.username,
            studentId: users.studentId,
            studentStrand: users.studentStrand,
            studentSection: users.studentSection,
            isLate: attendance.isLate,
            attendedAt: attendance.attendedAt,
        }).from(attendance)
            .innerJoin(users, eq(attendance.userId, users.id))
            .where(eq(attendance.eventId, eventId))
            .orderBy(desc(attendance.attendedAt));
        return res.status(200).json({ records });
    } catch (error) {
        if (error instanceof z.ZodError) return res.status(400).json({ message: "Invalid event ID." });
        console.error("Error retrieving officer event attendance:", error);
        return res.status(500).json({ message: "Unable to retrieve event attendance." });
    }
};