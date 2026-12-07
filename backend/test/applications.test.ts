import request from "supertest";
import { vi } from "vitest";
import { eq } from "drizzle-orm";
import app from "../src/server.ts";
import db from "../src/db/connections.ts";
import { adminApplications, studentApplications, users } from "../src/db/schema.ts";
import { sendApplicationRejectionEmail } from "../src/services/email.ts";
import {
    deleteApplicationIdPicture,
    deleteApplicationProfilePicture,
    uploadApplicationIdPicture,
} from "../src/services/azureBlob.ts";
import { generateToken } from "../src/utils/jwt.ts";
import { comparePassword, hashPassword } from "../src/utils/password.ts";
import { buildAuthCookie, clearDatabase, createTestUser } from "./setup/dbHelpers.ts";

const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const studentForm = (overrides: Record<string, string> = {}) => ({
    completeName: "Taylor Student",
    email: `student-${Date.now()}-${Math.random()}@example.com`,
    password: "student-password-123",
    confirmPassword: "student-password-123",
    studentLRN: `${String(Math.floor(Math.random() * 1_000_000_000_000)).padStart(12, "0")}`,
    studentId: `${new Date().getFullYear()}-${String(Math.floor(Math.random() * 10_000)).padStart(4, "0")}-ICP`,
    studentStrand: "ICT",
    studentSection: "12-12",
    ...overrides,
});

const submitStudentApplication = (fields: ReturnType<typeof studentForm>) =>
    request(app)
        .post("/api/applications/student")
        .field(fields)
        .attach("profilePicture", png, { filename: "student-profile.png", contentType: "image/png" })
        .attach("idPicture", png, { filename: "student-id.png", contentType: "image/png" });

const submitAdminApplication = (fields: Record<string, string>) =>
    request(app)
        .post("/api/applications/admin")
        .field(fields)
        .attach("profilePicture", png, { filename: "admin-profile.png", contentType: "image/png" })
        .attach("idPicture", png, { filename: "admin-id.png", contentType: "image/png" });

describe("Registration applications", () => {
    afterEach(async () => {
        await clearDatabase();
        vi.clearAllMocks();
    });

    it("keeps a student pending until an active admin approves, then allows the student to log in", async () => {
        const fields = studentForm();
        const { adminToken } = await createTestUser();
        const submitted = await submitStudentApplication(fields).expect(201);
        expect(submitted.body.application).toMatchObject({ status: "pending" });
        expect(submitted.body.application).not.toHaveProperty("password");

        const [application] = await db.select().from(studentApplications);
        expect(application?.status).toBe("pending");
        expect(application?.profilePictureUrl).toContain("applications/profile/");
        expect(application?.idPictureUrl).toContain("applications/id/");
        expect(application?.profilePictureUrl).not.toBe(application?.idPictureUrl);
        expect(await comparePassword(fields.password, application!.password)).toBe(true);

        await request(app)
            .post("/api/auth/login")
            .send({ role: "user", studentId: fields.studentId, password: fields.password })
            .expect(404);
        await request(app).get("/api/applications/student").expect(401);

        await request(app)
            .post(`/api/applications/student/${submitted.body.application.id}/approve`)
            .set("Cookie", buildAuthCookie(adminToken))
            .expect(200);

        const [createdUser] = await db.select().from(users).where(eq(users.email, fields.email));
        expect(createdUser).toMatchObject({
            role: "user",
            studentId: fields.studentId,
            studentLRN: fields.studentLRN,
            profilePictureUrl: application!.profilePictureUrl,
        });
        expect(createdUser?.profilePictureUrl).not.toBe(application?.idPictureUrl);
        expect(await comparePassword(fields.password, createdUser!.password)).toBe(true);
        await request(app)
            .post("/api/auth/login")
            .send({ role: "user", studentId: fields.studentId, password: fields.password })
            .expect(201);
        await request(app)
            .post(`/api/applications/student/${submitted.body.application.id}/approve`)
            .set("Cookie", buildAuthCookie(adminToken))
            .expect(409);
    });

    it("allows duplicate student applicants but blocks details belonging to a registered student", async () => {
        const fields = studentForm();
        await submitStudentApplication(fields).expect(201);

        const applicantDuplicateCheck = await request(app)
            .get("/api/applications/check-registered-accounts")
            .query({
                type: "student",
                email: fields.email,
                studentId: fields.studentId,
                studentLRN: fields.studentLRN,
            })
            .expect(200);
        expect(applicantDuplicateCheck.body.duplicateFields).toEqual([]);

        await submitStudentApplication(fields).expect(201);
        expect(await db.select().from(studentApplications)).toHaveLength(2);

        await db.insert(users).values({
            username: fields.completeName,
            email: fields.email,
            password: await hashPassword("registered-student-password"),
            role: "user",
            studentId: fields.studentId,
            studentLRN: fields.studentLRN,
            studentStrand: "ICT",
            studentSection: fields.studentSection,
        });

        const registeredAccountCheck = await request(app)
            .get("/api/applications/check-registered-accounts")
            .query({
                type: "student",
                email: fields.email,
                studentId: fields.studentId,
                studentLRN: fields.studentLRN,
            })
            .expect(200);
        expect(registeredAccountCheck.body.duplicateFields).toEqual(["email", "student ID", "LRN"]);

        const duplicateAccountSubmission = await submitStudentApplication(fields).expect(409);
        expect(duplicateAccountSubmission.body.duplicateFields).toEqual(["email", "student ID", "LRN"]);
        expect(await db.select().from(studentApplications)).toHaveLength(2);
    });

    it("reports the field responsible for a database unique violation", async () => {
        const studentSubmission = await submitStudentApplication(studentForm()).expect(201);
        const [studentApplication] = await db.select().from(studentApplications);
        vi.mocked(uploadApplicationIdPicture).mockResolvedValueOnce(studentApplication!.idPictureUrl);

        const studentConflict = await submitStudentApplication(studentForm()).expect(409);
        expect(studentConflict.body).toMatchObject({
            message: "Duplicate value detected for: ID picture.",
            duplicateFields: ["ID picture"],
        });

        const adminFields = {
            completeName: "Unique Conflict Admin",
            username: `unique-conflict-${Date.now()}`,
            email: `unique-conflict-${Date.now()}@example.com`,
            password: "admin-password-123",
            confirmPassword: "admin-password-123",
        };
        await submitAdminApplication(adminFields).expect(201);
        const [adminApplication] = await db.select().from(adminApplications);
        vi.mocked(uploadApplicationIdPicture).mockResolvedValueOnce(adminApplication!.idPictureUrl);
        const adminConflict = await submitAdminApplication({
            ...adminFields,
            username: `${adminFields.username}-second`,
            email: `second-${adminFields.email}`,
        }).expect(409);
        expect(adminConflict.body).toMatchObject({
            message: "Duplicate value detected for: ID picture.",
            duplicateFields: ["ID picture"],
        });

        const { adminToken } = await createTestUser();
        await db.insert(users).values({
            username: "Profile Picture Conflict",
            email: "profile-picture-conflict@example.com",
            password: await hashPassword("registered-account-password"),
            role: "user",
            profilePictureUrl: studentApplication!.profilePictureUrl,
        });
        const approvalConflict = await request(app)
            .post(`/api/applications/student/${studentSubmission.body.application.id}/approve`)
            .set("Cookie", buildAuthCookie(adminToken))
            .expect(409);
        expect(approvalConflict.body).toMatchObject({
            message: "An account already uses: profile picture.",
            duplicateFields: ["profile picture"],
        });

        await db.insert(users).values({
            username: studentApplication!.completeName,
            email: studentApplication!.email,
            password: await hashPassword("duplicate-student-account-password"),
            role: "user",
            studentId: studentApplication!.studentId,
            studentLRN: studentApplication!.studentLRN,
            studentStrand: studentApplication!.studentStrand,
            studentSection: studentApplication!.studentSection,
        });
        const accountConflict = await request(app)
            .post(`/api/applications/student/${studentSubmission.body.application.id}/approve`)
            .set("Cookie", buildAuthCookie(adminToken))
            .expect(409);
        expect(accountConflict.body).toMatchObject({
            message: "A registered account already uses: email, Student ID, LRN.",
            duplicateFields: ["email", "Student ID", "LRN"],
        });
    });

    it("requires a separate profile picture on the backend", async () => {
        await request(app)
            .post("/api/applications/student")
            .field(studentForm())
            .attach("idPicture", png, { filename: "student-id.png", contentType: "image/png" })
            .expect(400, { message: "A 2x2 profile picture is required." });
        expect(await db.select().from(studentApplications)).toHaveLength(0);
    });

    it("rejects mismatched password confirmation on the backend", async () => {
        await submitStudentApplication(studentForm({ confirmPassword: "different-password" }))
            .expect(400, { message: "Passwords do not match." });
        expect(await db.select().from(studentApplications)).toHaveLength(0);
    });

    it("creates admin access only after an active administrator approves the application", async () => {
        const { adminToken } = await createTestUser();
        const fields = {
            completeName: "Approved Admin",
            username: `approved-admin-${Date.now()}`,
            email: `approved-admin-${Date.now()}@example.com`,
            password: "approved-admin-password",
            confirmPassword: "approved-admin-password",
        };
        const submitted = await submitAdminApplication(fields).expect(201);
        await submitAdminApplication({ ...fields, completeName: "Another Pending Candidate" }).expect(201);

        const pendingApplicantCheck = await request(app)
            .get("/api/applications/check-registered-accounts")
            .query({ type: "admin", email: fields.email, username: fields.username })
            .expect(200);
        expect(pendingApplicantCheck.body.duplicateFields).toEqual([]);

        expect(await db.select().from(users).where(eq(users.email, fields.email))).toHaveLength(0);

        await request(app)
            .post(`/api/applications/admin/${submitted.body.application.id}/approve`)
            .set("Cookie", buildAuthCookie(adminToken))
            .expect(200);

        const [createdAdmin] = await db.select().from(users).where(eq(users.email, fields.email));
        const [adminApplication] = await db.select().from(adminApplications)
            .where(eq(adminApplications.id, submitted.body.application.id));
        expect(createdAdmin).toMatchObject({
            username: fields.completeName,
            adminUsername: fields.username,
            role: "admin",
            profilePictureUrl: adminApplication!.profilePictureUrl,
        });
        expect(createdAdmin?.profilePictureUrl).not.toBe(adminApplication?.idPictureUrl);
        await request(app)
            .post("/api/auth/login")
            .send({ role: "admin", email: fields.email, password: fields.password })
            .expect(201);

        const duplicateCheck = await request(app)
            .get("/api/applications/check-registered-accounts")
            .query({
                type: "admin",
                email: fields.email.toUpperCase(),
                username: fields.username.toUpperCase(),
            })
            .expect(200);
        expect(duplicateCheck.body.duplicateFields).toEqual(["email", "username"]);

        const duplicateUsername = await submitAdminApplication({
            ...fields,
            completeName: "Another Candidate",
            email: `another-admin-${Date.now()}@example.com`,
        }).expect(409);
        expect(duplicateUsername.body.duplicateFields).toContain("username");
    });

    it("prevents self-approval of an admin application, then supports rejection email retry and safe deletion", async () => {
        const { testAdmin, adminToken } = await createTestUser();
        const fields = {
            completeName: "Candidate Admin",
            username: `candidate-${Date.now()}`,
            email: `candidate-${Date.now()}@example.com`,
            password: "admin-password-123",
            confirmPassword: "admin-password-123",
        };
        const submitted = await submitAdminApplication(fields).expect(201);

        const selfApprovalToken = await generateToken({
            id: testAdmin.id,
            username: testAdmin.username,
            email: fields.email,
            role: "admin",
            isActive: false,
        });
        await request(app)
            .post(`/api/applications/admin/${submitted.body.application.id}/approve`)
            .set("Cookie", buildAuthCookie(selfApprovalToken))
            .expect(403);

        const rejectionEmailMock = vi.mocked(sendApplicationRejectionEmail);
        rejectionEmailMock.mockReset();
        rejectionEmailMock.mockResolvedValue({ accepted: [fields.email], rejected: [] });
        rejectionEmailMock.mockResolvedValueOnce({
            accepted: [],
            rejected: [fields.email],
        });
        await request(app)
            .post(`/api/applications/admin/${submitted.body.application.id}/reject`)
            .set("Cookie", buildAuthCookie(adminToken))
            .send({ reason: "Please upload a clearer administrator ID." })
            .expect(200);

        const [rejected] = await db.select().from(adminApplications);
        expect(rejected).toMatchObject({
            status: "rejected",
            rejectionReason: "Please upload a clearer administrator ID.",
            rejectionEmailStatus: "failed",
            rejectionEmailAttempts: 1,
        });
        expect(vi.mocked(sendApplicationRejectionEmail)).toHaveBeenCalledWith(
            fields.email,
            fields.completeName,
            "Admin",
            "Please upload a clearer administrator ID.",
        );

        await request(app)
            .post(`/api/applications/admin/${submitted.body.application.id}/retry-email`)
            .set("Cookie", buildAuthCookie(adminToken))
            .expect(200);
        const [notified] = await db.select().from(adminApplications);
        expect(notified?.rejectionEmailStatus).toBe("sent");
        expect(notified?.rejectionEmailAttempts).toBe(2);

        await request(app)
            .delete(`/api/applications/admin/${submitted.body.application.id}`)
            .set("Cookie", buildAuthCookie(adminToken))
            .expect(200);
        expect(vi.mocked(deleteApplicationIdPicture)).toHaveBeenCalledWith(rejected!.idPictureUrl);
        expect(vi.mocked(deleteApplicationProfilePicture)).toHaveBeenCalledWith(rejected!.profilePictureUrl);
        expect(await db.select().from(adminApplications)).toHaveLength(0);
    });

    it("does not expose the retired direct account registration endpoint", async () => {
        await request(app).post("/api/auth/register").send({
            role: "admin",
            username: "public-admin",
            email: "public-admin@example.com",
            password: "password-123",
        }).expect(404);
    });
});
