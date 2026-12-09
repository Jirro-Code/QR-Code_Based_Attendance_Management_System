import Router from "express";
import { markAttendance, getAttendanceByEventId, getUserAttendance, updateAttendance, unarchiveAttendance, archiveAttendance, checkAttendance, getEventWithAttendanceByStrandAndSection, getAllEventWithAttendance, getAllArchivedEventWithAttendance, getAttendanceMonths, getAttendanceEventsForMonth, archiveAttendancesBulk, updateAttendancesBulk } from "../controllers/attendanceContoller.ts";
import { authAdminToken, authToken} from "../middlewares/authToken.ts";
import { validateBody, validateParams, validateQuery } from "../middlewares/validation.ts";
import { userStrandSchema } from "../db/schema.ts";
import z from "zod";


const router = Router();

const uuidSchema = z.object({
    id: z.uuid("Invalid UUID format")
});

const updateSchema = z.object({
    isLate: z.boolean("isLate must be true or false")
})

const strandSchema = z.object({
    strand: z.union([userStrandSchema, z.array(userStrandSchema)]).optional(),
    strandSection: z.union([z.string(), z.array(z.string())]).optional(),
    section: z.string().optional()
});
const monthSchema = strandSchema.extend({
    year: z.coerce.number().int().min(2000).max(9999),
    month: z.coerce.number().int().min(1).max(12),
});

const doubleUuidSchema = z.object({
    eventId: z.uuid("Invalid UUID format"),
    userId: z.uuid("Invalid UUID format")
});
const attendanceBulkIdsSchema = z.object({ ids: z.array(z.uuid()).min(1).refine((ids) => new Set(ids).size === ids.length) });
const attendanceBulkUpdateSchema = attendanceBulkIdsSchema.extend({ isLate: z.boolean() });


router.use(authToken);
router.get("/userId/:id", validateParams(uuidSchema), getUserAttendance);

router.use(authAdminToken);
router.get("/months", validateQuery(strandSchema), getAttendanceMonths);
router.get("/month", validateQuery(monthSchema), getAttendanceEventsForMonth);
router.get("/checkAttendance/:eventId/:userId", validateParams(doubleUuidSchema), checkAttendance);
router.post("/mark", validateBody(doubleUuidSchema), markAttendance);
router.get("/allEvents", getAllEventWithAttendance);
router.get("/allArchivedEvents", getAllArchivedEventWithAttendance);
router.get("/eventId/:id", validateParams(uuidSchema), getAttendanceByEventId);
router.get("/filter", validateQuery(strandSchema), getEventWithAttendanceByStrandAndSection);
router.put("/update/:id", validateParams(uuidSchema), validateBody(updateSchema), updateAttendance)
router.put("/update-bulk", validateBody(attendanceBulkUpdateSchema), updateAttendancesBulk);
router.patch("/archive-bulk", validateBody(attendanceBulkIdsSchema), archiveAttendancesBulk);
router.patch("/unarchive/:id", validateParams(uuidSchema), unarchiveAttendance);
router.patch("/archive/:id", validateParams(uuidSchema), archiveAttendance);

export default router