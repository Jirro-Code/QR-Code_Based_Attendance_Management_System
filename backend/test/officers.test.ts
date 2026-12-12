import request from "supertest";
import { and, eq } from "drizzle-orm";
import { v4 as uuid } from "uuid";
import app from "../src/server.ts";
import db from "../src/db/connections.ts";
import { attendanceOfficers, eventAttendanceOfficers } from "../src/db/schema.ts";
import { hashPassword } from "../src/utils/password.ts";
import { clearDatabase, createTestEvent, createTestUser } from "./setup/dbHelpers.ts";

const currentPhtYear = () => Number(new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Manila",
    year: "numeric",
}).format(new Date()));

const createOfficer = async (data: Partial<typeof attendanceOfficers.$inferInsert> = {}) => {
    const suffix = String(1000 + Math.floor(Math.random() * 9000));
    const [officer] = await db.insert(attendanceOfficers).values({
        username: "test-officer",
        firstName: "Test",
        lastName: "Officer",
        email: `officer-${uuid()}@example.com`,
        password: await hashPassword("officer-password"),
        employeeId: `ICPSMB-${currentPhtYear()}-${suffix}`,
        ...data,
    }).returning();
    if (!officer) throw new Error("Unable to create test attendance officer.");
    return officer;
};

const getCurrentPhtDate = () => new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
}).format(new Date());

describe("attendance officer system", () => {
    afterEach(async () => {
        await clearDatabase();
    });

    it("validates Employee IDs, prevents duplicate identity fields, and omits passwords", async () => {
        const { adminToken, userToken } = await createTestUser();
        const validEmployeeId = `ICPSMB-${currentPhtYear()}-1234`;
        const invalid = await request(app)
            .post("/api/officers/management")
            .set("Cookie", `token=${adminToken}`)
            .send({
                username: "officer-test",
                firstName: "Officer",
                middleName: "",
                lastName: "Test",
                email: "officer@example.com",
                password: "password1",
                employeeId: `ICPSMB-2013-1234`,
            })
            .expect(400);
        expect(invalid.body.message).toMatch(/Employee ID/);

        const created = await request(app)
            .post("/api/officers/management")
            .set("Cookie", `token=${adminToken}`)
            .send({
                username: "officer-test",
                firstName: "Officer",
                middleName: "",
                lastName: "Test",
                email: "officer@example.com",
                password: "password1",
                employeeId: validEmployeeId,
            })
            .expect(201);
        expect(created.body.officer).not.toHaveProperty("password");

        await request(app)
            .post("/api/officers/management")
            .set("Cookie", `token=${adminToken}`)
            .send({
                username: "duplicate-officer",
                firstName: "Duplicate",
                middleName: "",
                lastName: "Officer",
                email: "OFFICER@example.com",
                password: "password1",
                employeeId: `ICPSMB-${currentPhtYear()}-5678`,
            })
            .expect(409);

        await request(app)
            .get("/api/officers/management?archived=false&search=Officer")
            .set("Cookie", `token=${userToken}`)
            .expect(403);
        const listed = await request(app)
            .get("/api/officers/management?archived=false&search=Officer")
            .set("Cookie", `token=${adminToken}`)
            .expect(200);
        expect(listed.body.officers).toHaveLength(1);
        expect(listed.body.officers[0]).not.toHaveProperty("password");
    });

    it("creates and removes event assignments transactionally while retaining assignment history", async () => {
        const { adminToken, userToken } = await createTestUser();
        const officer = await createOfficer();
        const eventDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        const created = await request(app)
            .post("/api/events/create")
            .set("Cookie", `token=${adminToken}`)
            .send({
                eventName: "Officer Assignment Test",
                eventDate,
                eventStartTime: "09:00",
                eventEndTime: "10:00",
                eventLocation: "Officer Test Location",
                officerIds: [officer.id],
            })
            .expect(201);
        const eventId = created.body.event.id as string;
        const assignment = await db.query.eventAttendanceOfficers.findFirst({
            where: and(eq(eventAttendanceOfficers.eventId, eventId), eq(eventAttendanceOfficers.officerId, officer.id)),
        });
        expect(assignment?.isActive).toBe(true);

        await request(app)
            .put(`/api/events/update/${eventId}`)
            .set("Cookie", `token=${adminToken}`)
            .send({ officerIds: [] })
            .expect(200);
        const removedAssignment = await db.query.eventAttendanceOfficers.findFirst({
            where: and(eq(eventAttendanceOfficers.eventId, eventId), eq(eventAttendanceOfficers.officerId, officer.id)),
        });
        expect(removedAssignment?.isActive).toBe(false);
        expect(removedAssignment?.removedAt).toBeInstanceOf(Date);
        await request(app)
            .put(`/api/events/update/${eventId}`)
            .set("Cookie", `token=${adminToken}`)
            .send({ officerIds: [officer.id] })
            .expect(200);
        const assignmentHistory = await db.select().from(eventAttendanceOfficers)
            .where(and(eq(eventAttendanceOfficers.eventId, eventId), eq(eventAttendanceOfficers.officerId, officer.id)));
        expect(assignmentHistory).toHaveLength(2);
        expect(assignmentHistory.filter(({ isActive }) => isActive)).toHaveLength(1);

        await request(app)
            .post("/api/events/create")
            .set("Cookie", `token=${userToken}`)
            .send({
                eventName: "Unauthorized Assignment",
                eventDate,
                eventStartTime: "11:00",
                eventEndTime: "12:00",
                eventLocation: "Officer Test Location",
                officerIds: [officer.id],
            })
            .expect(403);

    });

    it("searches eligible officers and rejects concurrent overlapping assignments", async () => {
        const { adminToken } = await createTestUser();
        const officer = await createOfficer();
        const eventDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        const candidate = await request(app)
            .get("/api/officers/management/candidates")
            .query({
                search: officer.employeeId,
                eventDate,
                eventStartTime: "09:00",
                eventEndTime: "10:00",
            })
            .set("Cookie", `token=${adminToken}`)
            .expect(200);
        expect(candidate.body.officers.map(({ id }: { id: string }) => id)).toContain(officer.id);

        const createOverlappingEvent = (name: string, location: string) => request(app)
            .post("/api/events/create")
            .set("Cookie", `token=${adminToken}`)
            .send({
                eventName: name,
                eventDate,
                eventStartTime: "09:00",
                eventEndTime: "10:00",
                eventLocation: location,
                officerIds: [officer.id],
            });
        const responses = await Promise.all([
            createOverlappingEvent("Concurrent officer event A", "Officer Hall A"),
            createOverlappingEvent("Concurrent officer event B", "Officer Hall B"),
        ]);
        expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);

        const unavailable = await request(app)
            .get("/api/officers/management/candidates")
            .query({
                search: "Test Attendance Officer",
                eventDate,
                eventStartTime: "09:30",
                eventEndTime: "10:30",
            })
            .set("Cookie", `token=${adminToken}`)
            .expect(200);
        expect(unavailable.body.officers).toEqual([]);
    });

    it("limits officer sessions and attendance to active assigned events and ends access on archive", async () => {
        const { testAdmin, testUser, adminToken } = await createTestUser();
        const officer = await createOfficer();
        const eventDate = getCurrentPhtDate();
        const { testEvent: assignedEvent } = await createTestEvent({
            eventDate,
            eventStartTime: "00:00",
            eventEndTime: "23:59",
        }, testAdmin.id);
        const { testEvent: otherEvent } = await createTestEvent({
            eventDate,
            eventStartTime: "00:00",
            eventEndTime: "23:59",
        }, testAdmin.id);
        await db.insert(eventAttendanceOfficers).values({
            eventId: assignedEvent.id,
            officerId: officer.id,
            assignedBy: testAdmin.id,
        });

        await request(app)
            .post("/api/auth/login")
            .send({ role: "officer", email: officer.email, password: "officer-password" })
            .expect(400);

        const login = await request(app)
            .post("/api/auth/officer/login")
            .send({ employeeId: officer.employeeId, password: "officer-password" })
            .expect(200);
        const responseCookies = login.headers["set-cookie"];
        const cookies = Array.isArray(responseCookies) ? responseCookies : responseCookies ? [responseCookies] : [];
        const tokenCookie = cookies.find((cookie) => cookie.startsWith("token="));
        if (!tokenCookie) throw new Error("Officer login did not set a token cookie.");

        const officerEvents = await request(app)
            .get("/api/officers/assigned-events")
            .set("Cookie", tokenCookie!)
            .expect(200);
        expect(officerEvents.body.events.map((event: { id: string }) => event.id)).toEqual([assignedEvent.id]);
        const check = await request(app)
            .get(`/api/officers/attendance/check/${assignedEvent.id}/${testUser.id}`)
            .set("Cookie", tokenCookie!)
            .expect(200);
        expect(check.body.canMark).toBe(true);
        await request(app)
            .post("/api/officers/attendance/mark")
            .set("Cookie", tokenCookie!)
            .send({ eventId: assignedEvent.id, userId: testUser.id, isLate: true })
            .expect(201);
        await request(app)
            .post("/api/officers/attendance/mark")
            .set("Cookie", tokenCookie!)
            .send({ eventId: assignedEvent.id, userId: testUser.id, isLate: false })
            .expect(409);
        const records = await request(app)
            .get(`/api/officers/attendance/events/${assignedEvent.id}`)
            .set("Cookie", tokenCookie!)
            .expect(200);
        expect(records.body.records).toMatchObject([{ userId: testUser.id, isLate: true }]);
        await request(app)
            .get(`/api/officers/attendance/events/${otherEvent.id}`)
            .set("Cookie", tokenCookie!)
            .expect(403);
        await request(app)
            .get("/api/users/me")
            .set("Cookie", tokenCookie!)
            .expect(403);

        await request(app)
            .patch("/api/officers/management/archive")
            .set("Cookie", `token=${adminToken}`)
            .send({ ids: [officer.id] })
            .expect(200);
        await request(app)
            .get("/api/officers/assigned-events")
            .set("Cookie", tokenCookie!)
            .expect(403);
        const archivedAssignment = await db.query.eventAttendanceOfficers.findFirst({
            where: eq(eventAttendanceOfficers.officerId, officer.id),
        });
        expect(archivedAssignment?.isActive).toBe(false);
        await request(app)
            .patch("/api/officers/management/restore")
            .set("Cookie", `token=${adminToken}`)
            .send({ ids: [officer.id] })
            .expect(200);
        const restoredAssignment = await db.query.eventAttendanceOfficers.findFirst({
            where: eq(eventAttendanceOfficers.officerId, officer.id),
        });
        expect(restoredAssignment?.isActive).toBe(false);
    });
});
