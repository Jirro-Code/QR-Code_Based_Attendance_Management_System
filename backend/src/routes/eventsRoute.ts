import Router from "express";
import { authAdminToken, authToken } from "../middlewares/authToken.ts";
import { validateQuery, validateBody, validateParams} from "../middlewares/validation.ts";
import z from "zod";
import {
    createEvent,
    archiveEvent,
    archiveEvents,
    deleteEventLocation,
    endEventEarly,
    getAllEvents,
    getEventById,
    getEventLocations,
    getEventMonths,
    getEventsForMonth,
    searchEvents,
    unarchiveEvent,
    updateEvent,
} from "../controllers/eventsController.ts";

const router = Router();

const eventTimeSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/, "Time must use HH:mm format");

const createEventSchema = z.object({
    eventName: z.string().trim().min(2, "Event name must be at least 2 characters long").max(255),
    eventDescription: z.string().optional(),
    eventDate: z.iso.date("Invalid event date"),
    eventStartTime: eventTimeSchema,
    eventEndTime: eventTimeSchema,
    eventLocation: z.string().trim().min(2, "Event location must be at least 2 characters long").max(255),
});


const updateEventSchema = z.object({
    eventName: z.string().trim().min(2, "Event name must be at least 2 characters long").max(255).optional(),
    eventDescription: z.string().optional(),
    eventDate: z.iso.date("Invalid event date").optional(),
    eventStartTime: eventTimeSchema.optional(),
    eventEndTime: eventTimeSchema.optional(),
    eventLocation: z.string().trim().min(2, "Event location must be at least 2 characters long").max(255).optional(),
});


const searchSchema = z.object({
    search: z.string().min(1, "Search term must be at least 1 character long")
});


const uuidSchema = z.object({
    id: z.uuid("Invalid UUID format")
});

const monthSchema = z.object({
    year: z.coerce.number().int().min(2000).max(9999),
    month: z.coerce.number().int().min(1).max(12),
});

const bulkArchiveSchema = z.object({
    ids: z.array(z.uuid("Invalid event ID")).min(1),
});

router.use(authToken);
router.get("/months", getEventMonths);
router.get("/month", validateQuery(monthSchema), getEventsForMonth);
router.get("/eventId/:id", validateParams(uuidSchema), getEventById);
router.get("/all", getAllEvents);
router.get("/search", validateQuery(searchSchema), searchEvents);

router.use( authAdminToken );
router.get("/locations", getEventLocations);
router.delete("/locations/:id", validateParams(uuidSchema), deleteEventLocation);
router.post("/create", validateBody(createEventSchema), createEvent);
router.put("/update/:id", validateParams(uuidSchema), validateBody(updateEventSchema), updateEvent);
router.patch("/end-early/:id", validateParams(uuidSchema), endEventEarly);
router.patch("/archive-bulk", validateBody(bulkArchiveSchema), archiveEvents);
router.patch("/archive/:id", validateParams(uuidSchema), archiveEvent);
router.patch("/unarchive/:id", validateParams(uuidSchema), unarchiveEvent);


export default router;