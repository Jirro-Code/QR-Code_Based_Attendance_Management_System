import request from "supertest";
import { vi } from "vitest";
import app from "../src/server.ts";
import db from "../src/db/connections.ts";
import { attendanceOfficers } from "../src/db/schema.ts";
import { sendPasswordResetOTP } from "../src/services/email.ts";
import { comparePassword, hashPassword } from "../src/utils/password.ts";
import { buildAdminLoginBody, buildAuthCookie, buildUserLoginBody, createTestUser, clearDatabase } from "./setup/dbHelpers.ts";


describe("Authentication Tests", () => {
    afterEach(async () => {
        await clearDatabase();
    });
    
    describe("POST /api/auth/login", () => {
        it("should return 201 and a token for valid credentials", async () => {
            const { testUser, testUserPassword } = await createTestUser();
            
            const response = await request(app)
                .post("/api/auth/login")
                .send(buildUserLoginBody(testUser.studentId!, testUserPassword))
                .expect(201);
            
            console.log("Login Response:", response.body);
            expect(response.body).toHaveProperty("user");
            expect(response.headers["set-cookie"]).toBeDefined();
            expect(response.body.user).toMatchObject({
                username: testUser.username,
                email: testUser.email,
                role: testUser.role,
                studentId: testUser.studentId,
                studentLRN: testUser.studentLRN,
                studentStrand: testUser.studentStrand,
                studentSection: testUser.studentSection
            });
        });
        
        it("should return 201 and a token for valid admin credentials", async () => {
            const { testAdmin, testAdminPassword } = await createTestUser();
            
            const response = await request(app)
                .post("/api/auth/login")
                .send(buildAdminLoginBody(testAdmin.email, testAdminPassword))
                .expect(201);
            
            console.log("Login Response:", response.body);
            expect(response.body).toHaveProperty("user");
            expect(response.headers["set-cookie"]).toBeDefined();
            expect(response.body.user).toMatchObject({
                username: testAdmin.username,
                email: testAdmin.email,
                role: testAdmin.role
            });
        });

        it("allows an admin to set an Employee ID and use it instead of email to log in", async () => {
            const { testAdmin, testAdminPassword, adminToken } = await createTestUser();
            const { testAdmin: secondAdmin } = await createTestUser();
            const currentPhtYear = new Intl.DateTimeFormat("en", {
                timeZone: "Asia/Manila",
                year: "numeric",
            }).format(new Date());
            const employeeId = `ICPSMB-${currentPhtYear}-${String(Date.now() % 10000).padStart(4, "0")}`;

            await request(app)
                .put(`/api/users/update/${testAdmin.id}`)
                .set("Cookie", buildAuthCookie(adminToken))
                .field("employeeId", employeeId)
                .expect(200);

            const loginResponse = await request(app)
                .post("/api/auth/login")
                .send(buildAdminLoginBody(employeeId, testAdminPassword))
                .expect(201);
            expect(loginResponse.body.user).toMatchObject({ employeeId, role: "admin" });

            await request(app)
                .post("/api/auth/login")
                .send(buildAdminLoginBody(testAdmin.email, testAdminPassword))
                .expect(404);

            await request(app)
                .put(`/api/users/update/${secondAdmin.id}`)
                .set("Cookie", buildAuthCookie(adminToken))
                .field("employeeId", employeeId)
                .expect(409);

            await request(app)
                .put(`/api/users/update/${secondAdmin.id}`)
                .set("Cookie", buildAuthCookie(adminToken))
                .field("employeeId", `ICPSMB-2013-1234`)
                .expect(400);

            const clearIdResponse = await request(app)
                .put(`/api/users/update/${testAdmin.id}`)
                .set("Cookie", buildAuthCookie(adminToken))
                .field("employeeId", "")
                .expect(200);
            expect(clearIdResponse.body.user.employeeId).toBeNull();
            await request(app)
                .post("/api/auth/login")
                .send(buildAdminLoginBody(testAdmin.email, testAdminPassword))
                .expect(201);
        });
        
        it("should clear the auth cookie on logout", async () => {
            const { testUser, testUserPassword } = await createTestUser();
            
            const loginResponse = await request(app)
                .post("/api/auth/login")
                .send({
                    role: "user",
                    studentId: testUser.studentId,
                    password: testUserPassword
                })
                .expect(201);
                
            const response = await request(app)
                .post("/api/auth/logout")
                .set("Cookie", loginResponse.headers["set-cookie"]?.[0] ?? buildAuthCookie(loginResponse.body.token))
                .expect(200);
            
            console.log("Logout Response:", response.body);
            expect(response.body).toHaveProperty("message", "Logout successful");
            expect(response.headers["set-cookie"]?.[0]).toContain("token=");
        });
    })
    
    describe("POST /api/auth/forgotPassword", () => {
        it("should not send a reset OTP for an unregistered email", async () => {
            const response = await request(app)
                .post("/api/auth/forgotPassword")
                .send({
                    email: "not-registered@example.com",
                    role: "user"
                })
                .expect(404);
                
            expect(response.body).toHaveProperty("message", "User not found");
        });

        it("supports one-time OTP password reset for attendance officers", async () => {
            const email = `officer-reset-${Date.now()}@example.com`;
            const employeeId = `ICPSMB-${new Date().getFullYear()}-1234`;
            await db.insert(attendanceOfficers).values({
                username: "reset-officer",
                firstName: "Reset",
                lastName: "Officer",
                email,
                employeeId,
                password: await hashPassword("initial-password"),
            });
            vi.mocked(sendPasswordResetOTP).mockClear();

            await request(app)
                .patch(`/api/users/update-password/${encodeURIComponent(email)}`)
                .send({ role: "officer", password: "new-password-123" })
                .expect(403);

            await request(app)
                .post("/api/auth/forgotPassword")
                .send({ email, role: "officer" })
                .expect(200);
            const [sentEmail] = vi.mocked(sendPasswordResetOTP).mock.calls.at(-1) ?? [];
            if (!sentEmail) throw new Error("Officer reset OTP was not sent.");
            const otp = vi.mocked(sendPasswordResetOTP).mock.calls.at(-1)?.[1];
            if (!otp) throw new Error("Officer reset OTP was missing.");

            await request(app)
                .post("/api/auth/verifyOtp")
                .send({ email, role: "officer", otp })
                .expect(200);
            await request(app)
                .patch(`/api/users/update-password/${encodeURIComponent(email)}`)
                .send({ role: "officer", password: "new-password-123" })
                .expect(200);

            const officer = await db.query.attendanceOfficers.findFirst();
            expect(officer?.email).toBe(email);
            expect(await comparePassword("new-password-123", officer!.password)).toBe(true);
            await request(app)
                .patch(`/api/users/update-password/${encodeURIComponent(email)}`)
                .send({ role: "officer", password: "another-password-123" })
                .expect(403);
        });
    });
    
    describe("Error handling tests for auth controller", () =>{
        it("should return an error for invalid login credentials fot admin and user", async () => {
            const { testUser, testAdmin } = await createTestUser();
            
            const response = await request(app)
                .post("/api/auth/login")
                .send(buildAdminLoginBody(testAdmin.email, "wrongpassword"))
                .expect(401);
            
            console.log("Login Response:", response.body);
            expect(response.body).toHaveProperty("message", "Invalid Credentials");
            
            const response2 = await request(app)
                .post("/api/auth/login")
                .send({
                    role: "user",
                    studentId: testUser.studentId,
                    password: "wrongpassword"
                })
                .expect(401);
            
            console.log("Login Response:", response2.body);
            expect(response2.body).toHaveProperty("message", "Invalid Credentials");
        })
        
        it("should progressively lock admin and student logins after repeated failures", async () => {
            const { testUser, testAdmin } = await createTestUser();
            
            for (let attempt = 1; attempt <= 4; attempt++) {
                await request(app)
                    .post("/api/auth/login")
                    .send(buildAdminLoginBody(testAdmin.email, "wrongpassword"))
                    .expect(401);
            }
            
            const adminLockedResponse = await request(app)
                .post("/api/auth/login")
                .send(buildAdminLoginBody(testAdmin.email, "wrongpassword"))
                .expect(423);
            
            expect(adminLockedResponse.body).toHaveProperty("lockedUntil");
            expect(adminLockedResponse.body.message).toContain("3 minutes");
            
            for (let attempt = 1; attempt <= 4; attempt++) {
                await request(app)
                    .post("/api/auth/login")
                    .send(buildUserLoginBody(testUser.studentId!, "wrongpassword"))
                    .expect(401);
            }
            
            const studentLockedResponse = await request(app)
                .post("/api/auth/login")
                .send(buildUserLoginBody(testUser.studentId!, "wrongpassword"))
                .expect(423);
            
            expect(studentLockedResponse.body).toHaveProperty("lockedUntil");
            expect(studentLockedResponse.body.message).toContain("3 minutes");
        });
        
        it("should return an error for non-existing admin", async () => {
            const response = await request(app)
                .post("/api/auth/login")
                .send(buildAdminLoginBody("none@example.com", "wrongpassword"))
                .expect(404);
            
            console.log("Login Response:", response.body);
            expect(response.body).toHaveProperty("message", "User not found");
        })
        
        it("should return an error for non-existing user", async () => {
            const response = await request(app)
                .post("/api/auth/login")
                .send({
                    role: "user",
                    studentId: "2026-9999-ICP",
                    password: "wrongpassword"
                })
                .expect(404);
            
            console.log("Login Response:", response.body);
            expect(response.body).toHaveProperty("message", "User not found");
        })
        
        it("should return an error for an invalid admin Employee ID format", async () => {
            const response = await request(app)
                .post("/api/auth/login")
                .send({
                    role: "admin",
                    employeeId: "invalid-id",
                    password: "wrongpassword"
                })
                .expect(400);
            
            expect(response.body.message).toContain("Employee ID");
        })
        
        it("should return an error for invalid student ID format", async () => {
            const response = await request(app)
                .post("/api/auth/login")
                .send({
                    role: "user",
                    studentId: "isdf",
                    password: "wrongpassword"
                })
                .expect(400);
            
            console.log("Login Response:", response.body);
            expect(response.body.details[0].message).toBe("Student ID must be exactly 13 characters long");
        })
        
        it("should return an error for invalid password format", async () => {
            const response = await request(app)
                .post("/api/auth/login")
                .send({
                    role: "user",
                    studentId: "2026-1234-ICP",
                    password: "a"
                })
                .expect(400);
            
            console.log("Login Response:", response.body);
            expect(response.body.details[0].message).toBe("Password must be at least 6 characters long");
        })
        
        it("should return an error for missing student ID", async () => {
            const response = await request(app)
                .post("/api/auth/login")
                .send({
                    role: "user",
                    password: "wrongpassword"
                })
                .expect(400);
            
            console.log("Login Response:", response.body);
            expect(response.body).toHaveProperty("error", "Validation failed");
        })
        
        it("should return an error for missing admin Employee ID", async () => {
            const response = await request(app)
                .post("/api/auth/login")
                .send({
                    role: "admin",
                    password: "wrongpassword"
                })
                .expect(400);
            
            console.log("Login Response:", response.body);
            expect(response.body).toHaveProperty("error", "Validation failed");
        })
        
        it("should return an error for missing password", async () => {
            const response = await request(app)
                .post("/api/auth/login")
                .send({
                    role: "user",
                    studentId: "2026-1234-ICP"
                })
                .expect(400);
            
            console.log("Login Response:", response.body);
            expect(response.body.details[0].message).toBe("Invalid input: expected string, received undefined");
        });
        
        it("should return an error for invalid login role", async () => {
            const response = await request(app)
                .post("/api/auth/login")
                .send({
                    role: "invalidrole",
                    email: "testuser@example.com",
                    password: "testUser"
                })
                .expect(400);
            
            console.log("Login Response:", response.body);
            expect(response.body.details[0].message).toBe("Invalid discriminator value. Expected 'user' | 'admin'");
        });
        
    })
})