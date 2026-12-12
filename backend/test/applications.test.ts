import request from "supertest";
import { beforeEach, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import app from "../src/server.ts";
import db from "../src/db/connections.ts";
import { adminApplications, applicationSubmissions, studentApplications, users } from "../src/db/schema.ts";
import { sendApplicationRejectionEmail } from "../src/services/email.ts";
import {
    deleteApplicationIdPicture,
    deleteApplicationProfilePicture,
    uploadApplicationIdPicture,
    uploadApplicationProfilePicture,
} from "../src/services/azureBlob.ts";
import { generateToken } from "../src/utils/jwt.ts";
import { comparePassword, hashPassword } from "../src/utils/password.ts";
import { buildAuthCookie, clearDatabase, createTestUser } from "./setup/dbHelpers.ts";

const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const adminEmployeeId = () => `ICPSMB-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 10_000)).padStart(4, "0")}`;

const studentForm = (overrides: Record<string, string> = {}) => ({
    username: `student-${randomUUID()}`,
    firstName: "Taylor",
    lastName: "Student",
    email: `student-${Date.now()}-${Math.random()}@example.com`,
    password: "student-password-123",
    confirmPassword: "student-password-123",
    studentLRN: `${String(Math.floor(Math.random() * 1_000_000_000_000)).padStart(12, "0")}`,
    studentId: `${new Date().getFullYear()}-${String(Math.floor(Math.random() * 10_000)).padStart(4, "0")}-ICP`,
    studentStrand: "ICT",
    studentSection: "12-1",
    ...overrides,
});

type SubmissionOptions = { deviceCookie?: string; idempotencyKey?: string };

const createSubmissionRequest = (path: string, options: SubmissionOptions = {}) => {
    const submission = request(app)
        .post(path)
        .set("Idempotency-Key", options.idempotencyKey ?? randomUUID());
    if (options.deviceCookie) submission.set("Cookie", options.deviceCookie);
    return submission;
};

const submitStudentApplication = (fields: ReturnType<typeof studentForm>, options?: SubmissionOptions) =>
    createSubmissionRequest("/api/applications/student", options)
        .field(fields)
        .attach("profilePicture", png, { filename: "student-profile.png", contentType: "image/png" })
        .attach("idPicture", png, { filename: "student-id.png", contentType: "image/png" });

const submitAdminApplication = (fields: Record<string, string>, options?: SubmissionOptions) =>
    createSubmissionRequest("/api/applications/admin", options)
        .field(fields)
        .attach("profilePicture", png, { filename: "admin-profile.png", contentType: "image/png" })
        .attach("idPicture", png, { filename: "admin-id.png", contentType: "image/png" });

const getDeviceCookie = async () => {
    const response = await request(app).get("/api/applications/submission-limit").expect(200);
    const cookies = response.headers["set-cookie"];
    const cookie = (Array.isArray(cookies) ? cookies[0] : cookies)?.split(";")[0];
    if (!cookie) throw new Error("The application limit endpoint did not issue a device cookie.");
    return cookie;
};

describe("Registration applications", () => {
    beforeEach(() => {
        vi.mocked(uploadApplicationProfilePicture).mockImplementation(async () => `applications/profile/${randomUUID()}.jpg`);
        vi.mocked(uploadApplicationIdPicture).mockImplementation(async () => `applications/id/${randomUUID()}.jpg`);
        vi.mocked(deleteApplicationIdPicture).mockImplementation(async () => undefined);
        vi.mocked(deleteApplicationProfilePicture).mockImplementation(async () => undefined);
        vi.mocked(sendApplicationRejectionEmail).mockImplementation(async (email) => ({
            accepted: [email],
            rejected: [],
        }));
    });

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
            username: fields.username,
            firstName: fields.firstName,
            lastName: fields.lastName,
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
        vi.mocked(uploadApplicationIdPicture).mockResolvedValueOnce(studentApplication!.idPictureUrl!);

        const studentConflict = await submitStudentApplication(studentForm()).expect(409);
        expect(studentConflict.body).toMatchObject({
            message: "Duplicate value detected for: ID picture.",
            duplicateFields: ["ID picture"],
        });

        const adminFields = {
            firstName: "Unique",
            lastName: "Conflict Admin",
            employeeId: adminEmployeeId(),
            username: `unique-conflict-${Date.now()}`,
            email: `unique-conflict-${Date.now()}@example.com`,
            password: "admin-password-123",
            confirmPassword: "admin-password-123",
        };
        await submitAdminApplication(adminFields).expect(201);
        const [adminApplication] = await db.select().from(adminApplications);
        vi.mocked(uploadApplicationIdPicture).mockResolvedValueOnce(adminApplication!.idPictureUrl!);
        const adminConflict = await submitAdminApplication({
            ...adminFields,
            username: `${adminFields.username}-second`,
            email: `second-${adminFields.email}`,
            employeeId: adminEmployeeId(),
        }).expect(409);
        expect(adminConflict.body).toMatchObject({
            message: "Duplicate value detected for: ID picture.",
            duplicateFields: ["ID picture"],
        });

        const { adminToken } = await createTestUser();
        await db.insert(users).values({
            username: "Profile Picture Conflict",
            firstName: "Profile",
            lastName: "Conflict",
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
            username: studentApplication!.username,
            firstName: studentApplication!.firstName,
            lastName: studentApplication!.lastName,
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

    it("enforces five combined student and admin submissions per device and makes retries idempotent", async () => {
        const deviceCookie = await getDeviceCookie();
        for (let index = 0; index < 4; index += 1) {
            await submitStudentApplication(studentForm(), { deviceCookie }).expect(201);
        }

        const adminFields = {
            firstName: "Daily",
            lastName: "Limit Admin",
            employeeId: adminEmployeeId(),
            username: `daily-limit-${randomUUID()}`,
            email: `daily-limit-${randomUUID()}@example.com`,
            password: "admin-password-123",
            confirmPassword: "admin-password-123",
        };
        const idempotencyKey = randomUUID();
        await submitAdminApplication(adminFields, { deviceCookie, idempotencyKey }).expect(201);
        await submitAdminApplication(adminFields, { deviceCookie, idempotencyKey }).expect(200);
        expect(await db.select().from(applicationSubmissions)).toHaveLength(5);
        const [submission] = await db.select().from(applicationSubmissions);
        expect(submission).toMatchObject({
            deviceId: expect.any(String),
            applicationType: "student",
            ipAddress: expect.any(String),
            submittedAt: expect.any(Date),
        });
        expect(vi.mocked(uploadApplicationIdPicture)).toHaveBeenCalledTimes(5);

        const blocked = await submitStudentApplication(studentForm(), { deviceCookie }).expect(429);
        expect(blocked.body.message).toContain("daily application limit of 5");
        expect(blocked.body.resetAt).toBeTruthy();
        expect(vi.mocked(uploadApplicationIdPicture)).toHaveBeenCalledTimes(5);

        const limitStatus = await request(app)
            .get("/api/applications/submission-limit")
            .set("Cookie", deviceCookie)
            .expect(200);
        expect(limitStatus.body).toMatchObject({ limit: 5, submissionCount: 5, remaining: 0 });
        expect(limitStatus.body).not.toHaveProperty("deviceId");
        expect(limitStatus.body).not.toHaveProperty("ipAddress");
    });

    it("serializes simultaneous submissions across both application types", async () => {
        const deviceCookie = await getDeviceCookie();
        const submissions = Array.from({ length: 8 }, (_, index) => {
            const options = { deviceCookie, idempotencyKey: randomUUID() };
            if (index % 2 === 0) return submitStudentApplication(studentForm(), options);
            return submitAdminApplication({
                firstName: "Concurrent",
                lastName: `Admin ${index}`,
                employeeId: adminEmployeeId(),
                username: `concurrent-${randomUUID()}`,
                email: `concurrent-${randomUUID()}@example.com`,
                password: "admin-password-123",
                confirmPassword: "admin-password-123",
            }, options);
        });

        const responses = await Promise.all(submissions);
        expect(responses.filter((response) => response.status === 201)).toHaveLength(5);
        expect(responses.filter((response) => response.status === 429)).toHaveLength(3);
        expect(await db.select().from(applicationSubmissions)).toHaveLength(5);
        expect(vi.mocked(uploadApplicationIdPicture)).toHaveBeenCalledTimes(5);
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
            firstName: "Approved",
            lastName: "Admin",
            employeeId: adminEmployeeId(),
            username: `approved-admin-${Date.now()}`,
            email: `approved-admin-${Date.now()}@example.com`,
            password: "approved-admin-password",
            confirmPassword: "approved-admin-password",
        };
        const submitted = await submitAdminApplication(fields).expect(201);
        await submitAdminApplication({ ...fields, firstName: "Another", lastName: "Pending Candidate", employeeId: adminEmployeeId() }).expect(201);

        const pendingApplicantCheck = await request(app)
            .get("/api/applications/check-registered-accounts")
            .query({ type: "admin", email: fields.email, employeeId: fields.employeeId })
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
            username: fields.username,
            firstName: fields.firstName,
            lastName: fields.lastName,
            role: "admin",
            profilePictureUrl: adminApplication!.profilePictureUrl,
        });
        expect(createdAdmin?.profilePictureUrl).not.toBe(adminApplication?.idPictureUrl);
        await request(app)
            .post("/api/auth/login")
            .send({ role: "admin", employeeId: fields.employeeId, password: fields.password })
            .expect(201);

        const duplicateCheck = await request(app)
            .get("/api/applications/check-registered-accounts")
            .query({
                type: "admin",
                email: fields.email.toUpperCase(),
                employeeId: fields.employeeId,
            })
            .expect(200);
        expect(duplicateCheck.body.duplicateFields).toEqual(["email", "employee ID"]);

        const duplicateEmployeeId = await submitAdminApplication({
            ...fields,
            firstName: "Another",
            lastName: "Candidate",
            email: `another-admin-${Date.now()}@example.com`,
        }).expect(409);
        expect(duplicateEmployeeId.body.duplicateFields).toContain("employee ID");
    });

    it("prevents self-approval of an admin application, then supports rejection email retry and safe deletion", async () => {
        const { testAdmin, adminToken } = await createTestUser();
        const fields = {
            firstName: "Candidate",
            lastName: "Admin",
            employeeId: adminEmployeeId(),
            username: `candidate-${Date.now()}`,
            email: `candidate-${Date.now()}@example.com`,
            password: "admin-password-123",
            confirmPassword: "admin-password-123",
        };
        const submitted = await submitAdminApplication(fields).expect(201);
        const [submittedApplication] = await db.select().from(adminApplications);
        const originalIdPictureUrl = submittedApplication!.idPictureUrl;
        const originalProfilePictureUrl = submittedApplication!.profilePictureUrl;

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
            .send({ reason: "   " })
            .expect(400);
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
            idPictureUrl: null,
            profilePictureUrl: null,
        });
        expect(vi.mocked(deleteApplicationIdPicture)).toHaveBeenCalledWith(originalIdPictureUrl);
        expect(vi.mocked(deleteApplicationProfilePicture)).toHaveBeenCalledWith(originalProfilePictureUrl);
        expect(vi.mocked(sendApplicationRejectionEmail)).toHaveBeenCalledWith(
            fields.email,
            fields.username,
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
