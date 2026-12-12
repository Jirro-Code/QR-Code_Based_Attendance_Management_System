import { Router } from "express";
import { z } from "zod";
import {
    archiveAttendanceOfficers,
    checkOfficerAttendance,
    createAttendanceOfficer,
    getEventOfficerAssignments,
    getOfficerEventAttendance,
    getOfficerEvents,
    getOfficerManagementList,
    getAvailableOfficerCandidates,
    getOfficerSelf,
    getOfficerStudent,
    markOfficerAttendance,
    restoreAttendanceOfficers,
    updateAttendanceOfficer,
    updateEventOfficerAssignments,
} from "../controllers/officersController.ts";
import { authAdminToken, authOfficerToken, requireActiveAdmin } from "../middlewares/authToken.ts";
import { validateBody, validateParams, validateQuery } from "../middlewares/validation.ts";

const router = Router();
const officerIdParams = z.object({ id: z.uuid() });
const eventIdParams = z.object({ eventId: z.uuid() });
const eventStudentParams = z.object({ eventId: z.uuid(), userId: z.uuid() });
const managementQuery = z.object({
    archived: z.enum(["true", "false"]),
    search: z.string().trim().optional(),
});
const candidateQuery = z.object({
    search: z.string().trim().optional(),
    eventId: z.uuid().optional(),
    eventDate: z.iso.date().optional(),
    eventStartTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/).optional(),
    eventEndTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/).optional(),
}).refine((value) => {
    const fields = [value.eventDate, value.eventStartTime, value.eventEndTime];
    return fields.every((field) => field === undefined) || fields.every((field) => field !== undefined);
}, "Provide a complete event schedule to filter officer availability.");
const createOfficerSchema = z.object({
    username: z.string().trim().min(2).max(255),
    firstName: z.string().trim().min(2).max(255),
    middleName: z.string().trim().max(255).optional(),
    lastName: z.string().trim().min(2).max(255),
    email: z.email(),
    password: z.string().min(6),
    employeeId: z.string().length(16),
});
const updateOfficerSchema = z.object({
    username: z.string().trim().min(2).max(255).optional(),
    firstName: z.string().trim().min(2).max(255).optional(),
    middleName: z.string().trim().max(255).optional(),
    lastName: z.string().trim().min(2).max(255).optional(),
    email: z.email().optional(),
    password: z.string().min(6).optional(),
    employeeId: z.string().length(16).optional(),
}).refine((value) => Object.keys(value).length > 0, "Provide at least one field to update.");
const officerIdsSchema = z.object({
    ids: z.array(z.uuid()).min(1).refine((value) => new Set(value).size === value.length, "Officer IDs must be unique."),
});
const assignmentsSchema = z.object({
    officerIds: z.array(z.uuid()).refine((value) => new Set(value).size === value.length, "Officer IDs must be unique."),
});
const studentEventQuery = z.object({ eventId: z.uuid() });
const officerAttendanceSchema = z.object({
    eventId: z.uuid(),
    userId: z.uuid(),
});

const adminOnly = [authAdminToken, requireActiveAdmin] as const;

router.get("/management", ...adminOnly, validateQuery(managementQuery), getOfficerManagementList);
router.get("/management/candidates", ...adminOnly, validateQuery(candidateQuery), getAvailableOfficerCandidates);
router.post("/management", ...adminOnly, validateBody(createOfficerSchema), createAttendanceOfficer);
router.put("/management/:id", ...adminOnly, validateParams(officerIdParams), validateBody(updateOfficerSchema), updateAttendanceOfficer);
router.patch("/management/archive", ...adminOnly, validateBody(officerIdsSchema), archiveAttendanceOfficers);
router.patch("/management/restore", ...adminOnly, validateBody(officerIdsSchema), restoreAttendanceOfficers);
router.get("/events/:eventId/assignments", ...adminOnly, validateParams(eventIdParams), getEventOfficerAssignments);
router.put("/events/:eventId/assignments", ...adminOnly, validateParams(eventIdParams), validateBody(assignmentsSchema), updateEventOfficerAssignments);

router.use(authOfficerToken);
router.get("/me", getOfficerSelf);
router.get("/assigned-events", getOfficerEvents);
router.get("/students/:id", validateParams(officerIdParams), validateQuery(studentEventQuery), getOfficerStudent);
router.get("/attendance/check/:eventId/:userId", validateParams(eventStudentParams), checkOfficerAttendance);
router.post("/attendance/mark", validateBody(officerAttendanceSchema), markOfficerAttendance);
router.get("/attendance/events/:eventId", validateParams(eventIdParams), getOfficerEventAttendance);

export default router;
