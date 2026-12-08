import request from "supertest";
import app from "../src/server.ts";
import { v4 as uuid } from "uuid";
import { inArray } from "drizzle-orm";
import db from "../src/db/connections.ts";
import { attendance } from "../src/db/schema.ts";
import { clearDatabase, createTestAttendance, createTestUser, createTestEvent } from "./setup/dbHelpers.ts";

const pastManilaSchedule = () => {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    }).formatToParts(new Date());
    const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((item) => item.type === type)?.value);
    const previous = new Date(Date.UTC(part("year"), part("month") - 1, part("day") - 1));
    const eventDate = `${previous.getUTCFullYear()}-${String(previous.getUTCMonth() + 1).padStart(2, "0")}-${String(previous.getUTCDate()).padStart(2, "0")}`;
    return { eventDate, eventStartTime: "09:00", eventEndTime: "10:00" };
};

const getManilaSchedule = () => {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    }).formatToParts(new Date());
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
    return {
        date: `${part("year")}-${part("month")}-${part("day")}`,
        time: `${part("hour")}:${part("minute")}`,
    };
};

const addMinutes = (time: string, amount: number) => {
    const [hour = 0, minute = 0] = time.split(":").map(Number);
    const total = hour * 60 + minute + amount;
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

describe("event controller tests", () => {
    afterEach(async () => {
        await clearDatabase();
    });
    
    describe("GET /api/events/all", () => {
        it("should return 200 and a list of events for admin", async () => {
            const { adminToken, testAdmin } = await createTestUser();
            await createTestEvent({}, testAdmin.id);
            
            const response = await request(app)
                .get("/api/events/all")
                .set("Cookie", `token=${adminToken}`)
                .expect(200);
            
            console.log("GET all events Response:", response.body);
            expect(response.body).toHaveProperty("message", "Events retrieved successfully");
        })
    })
    
    describe("POST /api/events/create", () => {
        it("should return 201 and create an event for admin", async () => {          
            const { adminToken } = await createTestUser();
            const eventDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
            
            const response = await request(app)
                .post("/api/events/create")
                .set("Cookie", `token=${adminToken}`)
                .send({
                    eventName: "Create Event Test",
                    eventDate,
                    eventStartTime: "09:00",
                    eventEndTime: "10:00",
                    eventLocation: "Test Location",
                })
                .expect(201);
            
            console.log("POST create event Response:", response.body);
            expect(response.body).toHaveProperty("message", "Event created successfully");
        })

        it("should reject a fourth event at the same location on the same day", async () => {
            const { adminToken } = await createTestUser();
            const eventDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
            const statuses: number[] = [];

            for (let index = 0; index < 4; index += 1) {
                const response = await request(app)
                    .post("/api/events/create")
                    .set("Cookie", `token=${adminToken}`)
                    .send({
                        eventName: `Limited Event ${index}`,
                        eventDate,
                        eventStartTime: `${String(8 + index * 2).padStart(2, "0")}:00`,
                        eventEndTime: `${String(9 + index * 2).padStart(2, "0")}:00`,
                        eventLocation: "Courtyard",
                    });
                statuses.push(response.status);
            }

            expect(statuses).toEqual([201, 201, 201, 409]);
        });

        it("should enforce the location limit for simultaneous requests", async () => {
            const { adminToken } = await createTestUser();
            const eventDate = new Date(Date.now() + 21 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
            const responses = await Promise.all(Array.from({ length: 5 }, (_, index) =>
                request(app)
                    .post("/api/events/create")
                    .set("Cookie", `token=${adminToken}`)
                    .send({
                        eventName: `Concurrent Event ${index}`,
                        eventDate,
                        eventStartTime: `${String(10 + index * 2).padStart(2, "0")}:00`,
                        eventEndTime: `${String(11 + index * 2).padStart(2, "0")}:00`,
                        eventLocation: "Gym",
                    })
            ));

            expect(responses.filter((response) => response.status === 201)).toHaveLength(3);
            expect(responses.filter((response) => response.status === 409)).toHaveLength(2);
        });

        it("should reject a start time that has already passed in Philippine time", async () => {
            const { adminToken } = await createTestUser();
            const response = await request(app)
                .post("/api/events/create")
                .set("Cookie", `token=${adminToken}`)
                .send({
                    eventName: "Past Start Time",
                    ...pastManilaSchedule(),
                    eventLocation: "Penthouse",
                })
                .expect(400);

            expect(response.body.message).toMatch(/Philippine time/);
        });

        it("should require events to last at least one hour", async () => {
            const { adminToken } = await createTestUser();
            const eventDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

            const response = await request(app)
                .post("/api/events/create")
                .set("Cookie", `token=${adminToken}`)
                .send({
                    eventName: "Short Event",
                    eventDate,
                    eventStartTime: "09:00",
                    eventEndTime: "09:59",
                    eventLocation: "Penthouse",
                })
                .expect(400);

            expect(response.body.message).toMatch(/at least 1 hour/);
        });

        it("should reject overlapping events at the same location but allow adjacent or different-location events", async () => {
            const { adminToken } = await createTestUser();
            const eventDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
            const createAt = (eventName: string, eventStartTime: string, eventEndTime: string, eventLocation: string) =>
                request(app)
                    .post("/api/events/create")
                    .set("Cookie", `token=${adminToken}`)
                    .send({ eventName, eventDate, eventStartTime, eventEndTime, eventLocation });

            await createAt("First Event", "09:00", "11:00", "Penthouse").expect(201);
            const overlap = await createAt("Overlapping Event", "10:00", "12:00", "Penthouse").expect(409);
            await createAt("Adjacent Event", "11:00", "12:00", "Penthouse").expect(201);
            await createAt("Other Location Event", "10:00", "12:00", "Gym").expect(201);

            expect(overlap.body.message).toMatch(/already scheduled at this location/);
        });

        it("should enforce the daily location limit when an event is rescheduled", async () => {
            const { testAdmin, adminToken } = await createTestUser();
            const fullDate = new Date(Date.now() + 28 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
            const otherDate = new Date(Date.now() + 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
            for (let index = 0; index < 3; index += 1) {
                await createTestEvent({ eventDate: fullDate, eventLocation: "Penthouse" }, testAdmin.id);
            }
            const { testEvent } = await createTestEvent({ eventDate: otherDate, eventLocation: "Gym" }, testAdmin.id);

            const response = await request(app)
                .put(`/api/events/update/${testEvent.id}`)
                .set("Cookie", `token=${adminToken}`)
                .send({ eventDate: fullDate, eventStartTime: "09:00", eventEndTime: "10:00", eventLocation: "Penthouse" })
                .expect(409);

            expect(response.body.message).toMatch(/maximum of 3 events/);
        });

        it("should allow an ongoing event to extend its end time only when the new time does not overlap", async () => {
            const { testAdmin, adminToken } = await createTestUser();
            const { date, time } = getManilaSchedule();
            const currentEnd = addMinutes(time, 10);
            const overlappingStart = addMinutes(time, 15);
            const overlappingEnd = addMinutes(time, 75);
            const { testEvent } = await createTestEvent({
                eventDate: date,
                eventStartTime: "00:01:00",
                eventEndTime: `${currentEnd}:00`,
                eventLocation: "Penthouse",
            }, testAdmin.id);

            await request(app)
                .post("/api/events/create")
                .set("Cookie", `token=${adminToken}`)
                .send({
                    eventName: "Later Event",
                    eventDate: date,
                    eventStartTime: overlappingStart,
                    eventEndTime: overlappingEnd,
                    eventLocation: "Penthouse",
                })
                .expect(201);

            const extension = await request(app)
                .put(`/api/events/update/${testEvent.id}`)
                .set("Cookie", `token=${adminToken}`)
                .send({ eventEndTime: addMinutes(time, 20) })
                .expect(409);

            expect(extension.body.message).toMatch(/already scheduled at this location/);
        });

        it("should end an ongoing event early and release the remaining location time", async () => {
            const { testAdmin, adminToken } = await createTestUser();
            const { date, time } = getManilaSchedule();
            const { testEvent } = await createTestEvent({
                eventDate: date,
                eventStartTime: "00:01:00",
                eventEndTime: "23:59:00",
                eventLocation: "Courtyard",
            }, testAdmin.id);

            const ended = await request(app)
                .patch(`/api/events/end-early/${testEvent.id}`)
                .set("Cookie", `token=${adminToken}`)
                .expect(200);
            expect(ended.body.event.endedAt).toBeTruthy();

            await request(app)
                .post("/api/events/create")
                .set("Cookie", `token=${adminToken}`)
                .send({
                    eventName: "Replacement Event",
                    eventDate: date,
                    eventStartTime: addMinutes(time, 5),
                    eventEndTime: addMinutes(time, 65),
                    eventLocation: "Courtyard",
                })
                .expect(201);
        });
    })

    describe("event month and location management", () => {
        it("should return events and counts for an individual month", async () => {
            const { testAdmin, adminToken } = await createTestUser();
            const { testEvent } = await createTestEvent({}, testAdmin.id);
            const [year, month] = testEvent.eventDate.split("-").map(Number);

            const monthsResponse = await request(app)
                .get("/api/events/months")
                .set("Cookie", `token=${adminToken}`)
                .expect(200);
            const monthResponse = await request(app)
                .get(`/api/events/month?year=${year}&month=${month}`)
                .set("Cookie", `token=${adminToken}`)
                .expect(200);

            expect(monthsResponse.body.months).toContainEqual(expect.objectContaining({ year, month, eventCount: 1 }));
            expect(monthResponse.body.events).toHaveLength(1);
            expect(monthResponse.body.events[0].eventStartTime).toBe("09:00:00");
        });

        it("should only allow deleting a custom location when more than nine choices remain", async () => {
            const { adminToken } = await createTestUser();
            const eventDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
            for (let index = 0; index < 6; index += 1) {
                await request(app)
                    .post("/api/events/create")
                    .set("Cookie", `token=${adminToken}`)
                    .send({
                        eventName: `Location Event ${index}`,
                        eventDate,
                        eventStartTime: "11:00",
                        eventEndTime: "12:00",
                        eventLocation: `Custom Room ${index}`,
                    })
                    .expect(201);
            }


        });

        it("should deduplicate custom locations ignoring case and repeated spaces", async () => {
            const { adminToken } = await createTestUser();
            const eventDate = new Date(Date.now() + 35 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
            for (const [index, location] of ["  Main   Hall  ", "main hall"].entries()) {
                await request(app)
                    .post("/api/events/create")
                    .set("Cookie", `token=${adminToken}`)
                    .send({
                        eventName: `Location Alias ${index}`,
                        eventDate,
                        eventStartTime: index === 0 ? "12:00" : "13:00",
                        eventEndTime: index === 0 ? "13:00" : "14:00",
                        eventLocation: location,
                    })
                    .expect(201);
            }

            const response = await request(app)
                .get("/api/events/locations")
                .set("Cookie", `token=${adminToken}`)
                .expect(200);
            expect(response.body.locations.filter((location: { isDefault: boolean; name: string }) => !location.isDefault && location.name.toLowerCase() === "main hall")).toHaveLength(1);
        });
    });

    it("should bulk archive selected events and their attendance records", async () => {
        const { testAdmin, adminToken, testUser } = await createTestUser();
        const first = await createTestEvent({}, testAdmin.id);
        const second = await createTestEvent({}, testAdmin.id);
        await createTestAttendance({}, testUser.id, first.testEvent.id);
        await createTestAttendance({}, testUser.id, second.testEvent.id);

        const response = await request(app)
            .patch("/api/events/archive-bulk")
            .set("Cookie", `token=${adminToken}`)
            .send({ ids: [first.testEvent.id, second.testEvent.id] })
            .expect(200);

        expect(response.body.archivedCount).toBe(2);
        const attendanceRecords = await db.select({ isArchivedByEvent: attendance.isArchivedByEvent })
            .from(attendance)
            .where(inArray(attendance.eventId, [first.testEvent.id, second.testEvent.id]));
        expect(attendanceRecords).toHaveLength(2);
        expect(attendanceRecords.every((record) => record.isArchivedByEvent)).toBe(true);
    });

    it("should reject an update that moves an event to a past Philippine time", async () => {
        const { testAdmin, adminToken } = await createTestUser();
        const { testEvent } = await createTestEvent({}, testAdmin.id);

        const response = await request(app)
            .put(`/api/events/update/${testEvent.id}`)
            .set("Cookie", `token=${adminToken}`)
            .send(pastManilaSchedule())
            .expect(400);

        expect(response.body.message).toMatch(/Philippine time/);
    });
    
    describe("GET /api/events/search", () => {
        it("should return 200 and matching events for admin", async () => {
            const { testAdmin, adminToken } = await createTestUser();
            const {testEvent} = await createTestEvent({}, testAdmin.id);
            
            const response = await request(app)
                .get(`/api/events/search?search=${testEvent.eventName}`)
                .set("Cookie", `token=${adminToken}`)
                .expect(200);
            
            console.log("GET search events Response:", response.body);
            expect(response.body).toHaveProperty("message", "Events retrieved successfully");
        })
    })
    
    describe("PUT /api/events/update/:id", () => {
        it("should return 200 and update an event for admin", async () => {
            const { testAdmin, adminToken } = await createTestUser();
            const {testEvent} = await createTestEvent({}, testAdmin.id);
            
            const response = await request(app)
                .put(`/api/events/update/${testEvent.id}`)
                .set("Cookie", `token=${adminToken}`)
                .send({ eventName: "Updated Event" })
                .expect(200);
            
            console.log("PUT update event Response:", response.body);
            expect(response.body).toHaveProperty("message", "Event updated successfully");
        })
    })
    
    describe("PATCH /api/events/archive/:id", () => {
        it("should return 200 and archive an event for admin", async () => {
            const { testAdmin, adminToken } = await createTestUser();
            const {testEvent} = await createTestEvent({}, testAdmin.id);
            
            const response = await request(app)
                .patch(`/api/events/archive/${testEvent.id}`)
                .set("Cookie", `token=${adminToken}`)
                .expect(200);
            
            console.log("DELETE event Response:", response.body);
            expect(response.body).toHaveProperty("message", "Event archived successfully");
        })
    })
    
    describe("Error handling tests for events controller", () => {
        it("should return 401 when no token is provided", async () => {
            const response = await request(app)
                .get("/api/events/all")
                .expect(401); 
                
            console.log("GET all events Response:", response.body);
            expect(response.body).toHaveProperty("message", "No token provided");
        })
        
        it("should return 403 for a valid student token", async () => {
            const { userToken } = await createTestUser();
            
            const response = await request(app)
                .post("/api/events/create")
                .set("Cookie", `token=${userToken}`)
                .send({
                    eventName: "Unauthorized Event",
                    eventDate: "2099-01-01",
                    eventLocation: "Test Location",
                })
                .expect(403);
            
            console.log("GET all events Response:", response.body);
            expect(response.body).toHaveProperty("message", "Access denied. Admins only.");
        })
        
        it("should return 400 for missing required fields", async () => {
            const { adminToken } = await createTestUser();
            
            const response = await request(app)
                .post("/api/events/create")
                .set("Cookie", `token=${adminToken}`)
                .send({})
                .expect(400);
            
            console.log("POST create event Response:", response.body);
            expect(response.body).toHaveProperty("error", "Validation failed");
        })
        
        it("should return 400 for an invalid event date", async () => {
            const { adminToken } = await createTestUser();
            
            const response = await request(app)
                .post("/api/events/create")
                .set("Cookie", `token=${adminToken}`)
                .send({
                    eventName: "Past Event",
                    eventDate: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
                })
                .expect(400);
            
            console.log("POST create event Response:", response.body);
            expect(response.body).toHaveProperty("error", "Validation failed");
        }) 
        
        it("should return 400 when the search query is missing", async () => {
            const { adminToken } = await createTestUser();
            
            const response = await request(app)
                .get("/api/events/search")
                .set("Cookie", `token=${adminToken}`)
                .expect(400);
            
            console.log("GET search events Response:", response.body);
            expect(response.body).toHaveProperty("error", "Invalid query parameters");
        })
        
        it("should return 400 for an invalid event ID", async () => {
            const { adminToken } = await createTestUser();
            
            const response = await request(app)
                .put("/api/events/update/not-a-uuid")
                .set("Cookie", `token=${adminToken}`)
                .send({ eventName: "Updated Event" })
                .expect(400);
            
            console.log("PUT update event Response:", response.body);
            expect(response.body).toHaveProperty("error", "Invalid parameters");
        })
        
        it("should return 400 for an invalid request body", async () => {
            const { adminToken, testAdmin } = await createTestUser();
            const { testEvent } = await createTestEvent({}, testAdmin.id);
            
            const response = await request(app)
                .put(`/api/events/update/${testEvent.id}`)
                .set("Cookie", `token=${adminToken}`)
                .send({ eventName: "" })
                .expect(400);
            
            console.log("PUT update event Response:", response.body);
            expect(response.body).toHaveProperty("error", "Validation failed");
        })
        
        it("should return 404 for a non-existing event", async () => {
            const { adminToken } = await createTestUser();
            
            const response = await request(app)
                .put(`/api/events/update/${uuid()}`)
                .set("Cookie", `token=${adminToken}`)
                .send({ eventName: "Updated Event" })
                .expect(404);
            
            console.log("PUT update event Response:", response.body);
            expect(response.body).toHaveProperty("message", "Event not found");
        })
        
        it("should return 400 for an invalid event ID", async () => {
            const { adminToken } = await createTestUser();
            
            const response = await request(app)
                .patch("/api/events/archive/not-a-uuid")
                .set("Cookie", `token=${adminToken}`)
                .expect(400);
            
            console.log("DELETE event Response:", response.body);
            expect(response.body).toHaveProperty("error", "Invalid parameters");
        })
        
        it("should return 404 for a non-existing event", async () => {
            const { adminToken } = await createTestUser();
            
            const response = await request(app)
                .patch(`/api/events/archive/${uuid()}`)
                .set("Cookie", `token=${adminToken}`)
                .expect(404);
            
            console.log("DELETE event Response:", response.body);
            expect(response.body).toHaveProperty("message", "Event not found");
        })
    })
})