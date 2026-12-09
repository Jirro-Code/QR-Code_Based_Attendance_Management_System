import request from "supertest";
import app from "../src/server.ts";
import { v4 as uuid } from "uuid";
import db from "../src/db/connections.ts";
import { attendance } from "../src/db/schema.ts";
import { clearDatabase, createMultipleUser, createTestAttendance, createTestEvent, createTestUser } from "./setup/dbHelpers.ts";

describe("user controller tests", () => {
    afterEach(async () => {
        await clearDatabase();
    });
    
    describe("GET /api/users/all", () => {
        it("should return 200 and a list of users for admin", async () => {
            const { testAdminsToken } = await createMultipleUser({}, 5, 5);
            
            const response = await request(app)
                .get("/api/users/role/user")
                .set("Cookie", `token=${testAdminsToken[0] ?? ""}`)
                .expect(200);
            
            console.log("GET all users Response:", response.body);
            expect(response.body).toHaveProperty("message", "Users retrieved successfully");
            expect(response.body.users).toHaveLength(5);
        })
    })
    
    describe("GET /api/users/role/:role", () => {
        it("should return 200 and a list of users with the specified role for admin", async () => {
            const { testAdminsToken } = await createMultipleUser({}, 5, 2);
            
            const response = await request(app)
                .get("/api/users/role/user")
                .set("Cookie", `token=${testAdminsToken[0] ?? ""}`)
                .expect(200);
            
            console.log("GET all users by role of user Response:", response.body);
            expect(response.body).toHaveProperty("message", "Users retrieved successfully");
            expect(response.body.users).toHaveLength(5);
            const response2 = await request(app)
                .get("/api/users/role/admin")
                .set("Cookie", `token=${testAdminsToken[0] ?? ""}`)
                .expect(200);
            
            console.log("GET all users by role of admin Response:", response2.body);
            expect(response2.body).toHaveProperty("message", "Users retrieved successfully");
            expect(response2.body.users).toHaveLength(2);
        })
    })

    describe("GET /api/users/student-groups and /students-by-group", () => {
        it("should count active and archived strands, sections, and students consistently", async () => {
            const { testUsers: roomAUsers, testAdminsToken } = await createMultipleUser(
                { studentStrand: "ICT", studentSection: "Room A" },
                2,
                1,
            );
            await createMultipleUser({ studentStrand: "ICT", studentSection: "Room B" }, 1, 0);
            const { testUsers: unassignedUsers } = await createMultipleUser(
                { studentStrand: "ICT", studentSection: "   " },
                1,
                0,
            );
            const adminToken = testAdminsToken[0] ?? "";

            const strandGroups = await request(app)
                .get("/api/users/student-groups?archived=false")
                .set("Cookie", `token=${adminToken}`)
                .expect(200);
            expect(strandGroups.body.groups).toContainEqual({ name: "ICT", studentCount: 4 });

            const sections = await request(app)
                .get("/api/users/student-groups?archived=false&strand=ICT")
                .set("Cookie", `token=${adminToken}`)
                .expect(200);
            expect(sections.body.groups).toEqual([
                { name: "Room A", studentCount: 2 },
                { name: "Room B", studentCount: 1 },
                { name: "Unassigned", studentCount: 1 },
            ]);

            const roster = await request(app)
                .get("/api/users/students-by-group?archived=false&strand=ICT&section=Room%20A")
                .set("Cookie", `token=${adminToken}`)
                .expect(200);
            expect(roster.body.users).toHaveLength(2);
            expect(roster.body.users.every((user: { password?: string }) => !("password" in user))).toBe(true);

            const strandRoster = await request(app)
                .get("/api/users/students-by-group?archived=false&strand=ICT")
                .set("Cookie", `token=${adminToken}`)
                .expect(200);
            expect(strandRoster.body.users).toHaveLength(4);

            await request(app)
                .patch(`/api/users/archive/${roomAUsers[0]!.id}`)
                .set("Cookie", `token=${adminToken}`)
                .expect(200);
            const archivedRoster = await request(app)
                .get("/api/users/students-by-group?archived=true&strand=ICT&section=Room%20A")
                .set("Cookie", `token=${adminToken}`)
                .expect(200);
            expect(archivedRoster.body.users.map((user: { id: string }) => user.id)).toEqual([roomAUsers[0]!.id]);

            const unassignedRoster = await request(app)
                .get("/api/users/students-by-group?archived=false&strand=ICT&section=Unassigned")
                .set("Cookie", `token=${adminToken}`)
                .expect(200);
            expect(unassignedRoster.body.users.map((user: { id: string }) => user.id)).toEqual([unassignedUsers[0]!.id]);
        });
    });

    describe("student direct search and bulk archive/restore", () => {
        it("searches only the requested student status and updates attendance flags transactionally", async () => {
            const { testUser, testAdmin, userToken, adminToken } = await createTestUser({
                username: "Unique Student Search",
                studentStrand: "ICT",
                studentSection: "Search Section",
            });
            const { testEvent } = await createTestEvent({}, testAdmin.id);
            await createTestAttendance({}, testUser.id, testEvent.id);

            for (const search of [testUser.username, testUser.studentId, testUser.studentLRN]) {
                const response = await request(app)
                    .get(`/api/users/students/search?archived=false&search=${encodeURIComponent(search ?? "")}`)
                    .set("Cookie", `token=${adminToken}`)
                    .expect(200);
                expect(response.body.users.map((user: { id: string }) => user.id)).toContain(testUser.id);
                expect(response.body.users.every((user: { password?: string }) => !("password" in user))).toBe(true);
            }

            await request(app)
                .get("/api/users/students/search?archived=false&search=Unique")
                .set("Cookie", `token=${userToken}`)
                .expect(403);

            const archived = await request(app)
                .patch("/api/users/students/archive-bulk")
                .set("Cookie", `token=${adminToken}`)
                .send({ ids: [testUser.id] })
                .expect(200);
            expect(archived.body.updatedCount).toBe(1);

            const activeSearch = await request(app)
                .get("/api/users/students/search?archived=false&search=Unique")
                .set("Cookie", `token=${adminToken}`)
                .expect(200);
            const archivedSearch = await request(app)
                .get("/api/users/students/search?archived=true&search=Unique")
                .set("Cookie", `token=${adminToken}`)
                .expect(200);
            expect(activeSearch.body.users).toHaveLength(0);
            expect(archivedSearch.body.users.map((user: { id: string }) => user.id)).toEqual([testUser.id]);

            const archivedAttendance = await db.select({ isArchivedByStudent: attendance.isArchivedByStudent })
                .from(attendance);
            expect(archivedAttendance).toEqual([{ isArchivedByStudent: true }]);

            await request(app)
                .patch("/api/users/students/archive-bulk")
                .set("Cookie", `token=${adminToken}`)
                .send({ ids: [testUser.id] })
                .expect(409);

            const restored = await request(app)
                .patch("/api/users/students/restore-bulk")
                .set("Cookie", `token=${adminToken}`)
                .send({ ids: [testUser.id] })
                .expect(200);
            expect(restored.body.updatedCount).toBe(1);
            const restoredAttendance = await db.select({ isArchivedByStudent: attendance.isArchivedByStudent })
                .from(attendance);
            expect(restoredAttendance).toEqual([{ isArchivedByStudent: false }]);

            await request(app)
                .patch("/api/users/students/restore-bulk")
                .set("Cookie", `token=${userToken}`)
                .send({ ids: [testUser.id] })
                .expect(403);
            await request(app)
                .patch("/api/users/students/restore-bulk")
                .set("Cookie", `token=${adminToken}`)
                .send({ ids: [testUser.id, testUser.id] })
                .expect(400);
        });
    });
    
    describe("GET /api/users/search", () => {
        it("should return 200 and a list of users matching the search term for admin", async () => {
            const { testUsers, testAdminsToken } = await createMultipleUser({}, 3, 1);
            
            const response = await request(app)
                .get(`/api/users/search?search=${testUsers[0]!.username}`)
                .set("Cookie", `token=${testAdminsToken[0] ?? ""}`)
                .expect(200);
            
            console.log("GET all users by search term Response:", response.body);
            expect(response.body).toHaveProperty("message", "Users retrieved successfully");
        })
    })
    
    describe("PUT /api/users/update/:id", () => {
        it("should return 200 and the updated user for admin", async () => {
            const { testUsers, testAdminsToken } = await createMultipleUser({}, 3, 1);
            
            const response = await request(app)
                .put(`/api/users/update/${testUsers[2]!.id}`)
                .set("Cookie", `token=${testAdminsToken[0] ?? ""}`)
                .send({ username: "updateduser" })
                .expect(200);
            
            console.log("PUT update user Response:", response.body);
            expect(response.body).toHaveProperty("message", "User updated successfully");
        })
    })
    
    describe("PATCH /api/users/archive/:id", () => {
        it("should return 200 and archive the user for admin", async () => {
            const { testUsers, testAdminsToken } = await createMultipleUser({}, 3, 1);
            
            const response = await request(app)
                .patch(`/api/users/archive/${testUsers[0]!.id}`)
                .set("Cookie", `token=${testAdminsToken[0] ?? ""}`)
                .expect(200);
            
            console.log("DELETE user Response:", response.body);
            expect(response.body).toHaveProperty("message", "User archived successfully");
        })
    })
    
    describe("Error handling tests for users controller", () => {
        it("should return 401 when no token is provided", async () => {
            const response = await request(app)
                .get("/api/users/all")
                .expect(401);
            
            console.log("GET all users Response:", response.body);
            expect(response.body).toHaveProperty("message", "No token provided");
        })
        
        it("should return 403 for a valid student token", async () => {
            const { testUsersToken } = await createMultipleUser({}, 3, 1);
            
            const response = await request(app)
                .get("/api/users/all")
                .set("Cookie", `token=${testUsersToken[0] ?? ""}`)
                .expect(403);
            
            console.log("GET all users Response:", response.body);
            expect(response.body).toHaveProperty("message", "Access denied. Admins only.");
        })
        
        it("should return 401 for a malformed token", async () => {
            const response = await request(app)
                .get("/api/users/all")
                .set("Cookie", "token=invalid.token.value")
                .expect(401);
            
            console.log("GET all users Response:", response.body);
            expect(response.body).toHaveProperty("message", "Invalid or expired token");
        })
        
        it("should return 400 for an invalid role parameter", async () => {
            const { testAdminsToken } = await createMultipleUser({}, 3, 1);
            
            const response = await request(app)
                .get("/api/users/role/not-a-role")
                .set("Cookie", `token=${testAdminsToken[0] ?? ""}`)
                .expect(400);
            
            console.log("GET users by invalid role Response:", response.body);
            expect(response.body).toHaveProperty("message", "Invalid role parameter");
        })
        
        it("should return 400 when the search query is missing", async () => {
            const { testAdminsToken } = await createMultipleUser({}, 3, 1);
            
            const response = await request(app)
                .get("/api/users/search")
                .set("Cookie", `token=${testAdminsToken[0] ?? ""}`)
                .expect(400);
            
            console.log("GET users by search Response:", response.body);
            expect(response.body).toHaveProperty("error", "Invalid query parameters");
        })
        
        it("should return 400 for an invalid user ID", async () => {
            const { testAdminsToken } = await createMultipleUser({}, 3, 1);
            
            const response = await request(app)
                .put("/api/users/update/not-a-uuid")
                .set("Cookie", `token=${testAdminsToken[0] ?? ""}`)
                .send({ username: "updateduser" })
                .expect(400);
            
            console.log("PUT update user Response:", response.body);
            expect(response.body).toHaveProperty("error", "Invalid parameters");
        })
        
        it("should return 400 for an invalid request body", async () => {
            const { testUsers, testAdminsToken } = await createMultipleUser({}, 3, 1);
            
            const response = await request(app)
                .put(`/api/users/update/${testUsers[0]!.id}`)
                .set("Cookie", `token=${testAdminsToken[0] ?? ""}`)
                .send({ email: "invalid-email" })
                .expect(400);
            
            console.log("PUT update user Response:", response.body);
            expect(response.body).toHaveProperty("error", "Validation failed");
        })
        
        it("should return 404 for a non-existing user", async () => {
            const { testAdminsToken } = await createMultipleUser({}, 3, 1);
            
            const response = await request(app)
                .put(`/api/users/update/${uuid()}`)
                .set("Cookie", `token=${testAdminsToken[0] ?? ""}`)
                .send({ username: "updateduser" })
                .expect(404);
            
            console.log("PUT update user Response:", response.body);
            expect(response.body).toHaveProperty("message", "User not found");
        })
        
        it("should return 400 for an invalid user ID when deleting", async () => {
            const { testAdminsToken } = await createMultipleUser({}, 3, 1);
            
            const response = await request(app)
                .patch("/api/users/archive/not-a-uuid")
                .set("Cookie", `token=${testAdminsToken[0] ?? ""}`)
                .expect(400);
            
            console.log("DELETE user Response:", response.body);
            expect(response.body).toHaveProperty("error", "Invalid parameters");
        })
        
        it("should return 404 for a non-existing user", async () => {
            const { testAdminsToken } = await createMultipleUser({}, 3, 1);
            
            const response = await request(app)
                .patch(`/api/users/archive/${uuid()}`)
                .set("Cookie", `token=${testAdminsToken[0] ?? ""}`)
                .expect(404);
            
            console.log("DELETE user Response:", response.body);
            expect(response.body).toHaveProperty("message", "User not found");
        })
    })
})