import type { Response, Request } from "express";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/connections.ts";
import {
    adminApplications,
    applicationSubmissions,
    attendanceOfficers,
    studentApplications,
    userStrandSchema,
    users,
} from "../db/schema.ts";
import type { AuthenticatedRequest } from "../middlewares/authToken.ts";
import {
    deleteApplicationIdPicture,
    deleteApplicationProfilePicture,
    generateProfilePictureSASUrl,
    uploadApplicationIdPicture,
    uploadApplicationProfilePicture,
} from "../services/azureBlob.ts";
import { sendAccountApprovedEmail, sendApplicationRejectionEmail } from "../services/email.ts";
import {
    APPLICATION_SUBMISSION_LIMIT,
    ApplicationSubmissionLimitError,
    formatApplicationLimitReset,
    getApplicationSubmissionLimitStatus,
} from "../services/applicationLimit.ts";
import { hashPassword } from "../utils/password.ts";
import { isValidStudentSection } from "../services/studentSections.ts";




type ApplicationType = "student" | "admin";
type ApplicationStatus = "pending" | "approved" | "rejected";

const studentSubmissionSchema = z.object({
    username: z.string().trim().min(2).max(255),
    firstName: z.string().trim().min(2).max(255),
    middleName: z.string().trim().max(255).optional(),
    lastName: z.string().trim().min(2).max(255),
    email: z.email().transform((email) => email.trim().toLowerCase()),
    password: z.string().min(6).max(128),
    confirmPassword: z.string().min(6).max(128),
    studentLRN: z.string().regex(/^\d{12}$/, "Learner Reference Number must be 12 digits."),
    studentId: z.string().regex(/^\d{4}-\d{4}-ICP$/, "Student ID must use the format 2025-0000-ICP."),
    studentStrand: userStrandSchema,
    studentSection: z.string().trim().regex(/^12-\d+$/, "Section must use the format 12-# (for example, 12-12)."),
}).refine((value) => isValidStudentSection(value.studentStrand, value.studentSection), {
    path: ["studentSection"],
    message: "Section does not belong to the selected strand.",
});

const studentDuplicateFieldsSchema = z.object({
    email: z.email().transform((email) => email.trim().toLowerCase()),
    studentLRN: z.string().regex(/^\d{12}$/),
    studentId: z.string().regex(/^\d{4}-\d{4}-ICP$/),
});


const adminSubmissionSchema = z.object({
    username: z.string().trim().min(3).max(255),
    firstName: z.string().trim().min(2).max(255),
    middleName: z.string().trim().max(255).optional(),
    lastName: z.string().trim().min(2).max(255),
    email: z.email().transform((email) => email.trim().toLowerCase()),
    employeeId: z.string().regex(/^ICPSMB-\d{4}-\d{4}$/),
    password: z.string().min(6).max(128),
    confirmPassword: z.string().min(6).max(128),
});


const rejectionSchema = z.object({
    reason: z.string().trim().min(1, "A rejection reason is required.").max(2000),
});


const supportedImage = (file: Express.Multer.File) => {
    const bytes = file.buffer;
    if (file.mimetype === "image/png") {
        return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    }
    if (file.mimetype === "image/jpeg") {
        return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    }
    if (file.mimetype === "image/webp") {
        return bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
    }
    return false;
};


const getApplicationImages = (req: Request) => {
    const files = req.files && !Array.isArray(req.files) ? req.files : {};
    return {
        profilePicture: files.profilePicture?.[0],
        idPicture: files.idPicture?.[0],
    };
};


class DuplicateAccountError extends Error {
    readonly duplicateFields: string[];
    constructor(duplicateFields: string[]) {
        super(`A registered account already uses: ${duplicateFields.join(", ")}.`);
        this.duplicateFields = duplicateFields;
    }
}


const findUniqueViolation = (error: unknown) => {
    const seen = new Set<object>();
    let current = error;
    while (typeof current === "object" && current !== null && !seen.has(current)) {
        seen.add(current);
        if ("code" in current && current.code === "23505") {
            return {
                constraint: "constraint" in current && typeof current.constraint === "string"
                    ? current.constraint
                    : undefined,
            };
        }
        current = "cause" in current ? current.cause : null;
    }
    return null;
};


const isUniqueViolation = (error: unknown) => findUniqueViolation(error) !== null;

const uniqueConstraintFields: Record<string, string> = {
    users_email_unique: "email",
    users_student_id_unique: "Student ID",
    users_student_LRN_unique: "LRN",
    users_profile_picture_url_unique: "profile picture",
    student_applications_email_unique: "email",
    student_applications_id_unique: "Student ID",
    student_applications_lrn_unique: "LRN",
    student_applications_profile_picture_url_unique: "profile picture",
    student_applications_id_picture_url_unique: "ID picture",
    admin_applications_email_unique: "email",
    admin_applications_employee_id_unique: "employee ID",
    admin_applications_profile_picture_url_unique: "profile picture",
    admin_applications_id_picture_url_unique: "ID picture",
};

const getUniqueViolationFields = (error: unknown) => {
    const violation = findUniqueViolation(error);
    if (!violation?.constraint) return [];
    const field = uniqueConstraintFields[violation.constraint];
    return field ? [field] : [];
};


const sendApplicationEmail = async ( type: ApplicationType, applicationId: string, applicantName: string, email: string, reason: string) => {

    const table = type === "student" ? studentApplications : adminApplications;
    const now = new Date();

    const [attempted] = await db.update(table)
        .set({
            rejectionEmailStatus: "queued",
            rejectionEmailLastAttemptAt: now,
            rejectionEmailAttempts: sql`${table.rejectionEmailAttempts} + 1`,
            rejectionEmailLastError: null,
        })
        .where(eq(table.id, applicationId))
        .returning({ id: table.id });

    if (!attempted) throw new Error("Rejected application could not be found.");

    try {
        const result = await sendApplicationRejectionEmail(
            email,
            applicantName,
            type === "student" ? "Student" : "Admin",
            reason,
        );

        if (result.rejected.some((recipient) => recipient.toLowerCase() === email.toLowerCase())) {
            throw new Error("The email provider rejected the applicant address.");
        }

        await db.update(table).set({ rejectionEmailStatus: "sent", rejectionEmailSentAt: new Date(), rejectionEmailLastError: null, }).where(eq(table.id, applicationId));

        return { sent: true, error: null };
    }
    catch (error) {
        const message = error instanceof Error ? error.message : "Email delivery failed.";

        await db.update(table).set({
            rejectionEmailStatus: "failed",
            rejectionEmailLastError: message.slice(0, 2000),
        }).where(eq(table.id, applicationId));

        return { sent: false, error: "The rejection was recorded, but the notification email could not be delivered." };
    }
};


const hasRegisteredEmail = (tx: ApplicationTransaction, email: string) =>
    hasAccountEmailConflict(tx, email.toLowerCase());

const hasDuplicateEmployeeId = async (tx: Parameters<Parameters<typeof db.transaction>[0]>[0], employeeId: string) => {
    const [user] = await tx.select({ id: users.id }).from(users).where(eq(users.employeeId, employeeId)).limit(1);
    return Boolean(user);
};

type ApplicationTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

const BCRYPT_HASH = /^\$2[aby]\$\d{2}\$.{53}$/;

// Applications now store a bcrypt hash. Rows submitted before that change still hold plain text,
// so approval hashes those once instead of copying plain text into users.password.
const toStoredPassword = (stored: string) => BCRYPT_HASH.test(stored) ? Promise.resolve(stored) : hashPassword(stored);

const findPreviousSubmission = (deviceId: string, idempotencyKey: string) =>
    db.query.applicationSubmissions.findFirst({
        where: and(
            eq(applicationSubmissions.deviceId, deviceId),
            eq(applicationSubmissions.idempotencyKey, idempotencyKey),
        ),
    });

class SelfApprovalError extends Error {}

const assertNotSelfReview = async (tx: ApplicationTransaction, reviewerId: string, tokenEmail: string | undefined, applicantEmail: string) => {
    const applicant = applicantEmail.trim().toLowerCase();
    if (tokenEmail && tokenEmail.trim().toLowerCase() === applicant) throw new SelfApprovalError();
    const [reviewer] = await tx.select({ email: users.email }).from(users).where(eq(users.id, reviewerId)).limit(1);
    if (reviewer && reviewer.email.trim().toLowerCase() === applicant) throw new SelfApprovalError();
};


class IdempotencyKeyConflictError extends Error {}

const createApplicationWithinDailyLimit = async <T extends { id: string }>(params: {
    deviceId: string;
    idempotencyKey: string;
    ipAddress: string | null;
    type: ApplicationType;
    createApplication: (tx: ApplicationTransaction) => Promise<T>;
}) => db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`application-limit:${params.deviceId}`}, 0))`);

    const previousSubmission = await tx.query.applicationSubmissions.findFirst({
        where: and(
            eq(applicationSubmissions.deviceId, params.deviceId),
            eq(applicationSubmissions.idempotencyKey, params.idempotencyKey),
        ),
    });
    if (previousSubmission) {
        if (previousSubmission.applicationType !== params.type) throw new IdempotencyKeyConflictError();
        return { replayed: true as const, application: null };
    }

    const limitStatus = await getApplicationSubmissionLimitStatus(tx, params.deviceId);
    if (limitStatus.submissionCount >= APPLICATION_SUBMISSION_LIMIT) {
        throw new ApplicationSubmissionLimitError(limitStatus.resetAt);
    }

    const application = await params.createApplication(tx);
    await tx.insert(applicationSubmissions).values({
        deviceId: params.deviceId,
        applicationType: params.type,
        applicationId: application.id,
        idempotencyKey: params.idempotencyKey,
        ipAddress: params.ipAddress,
        submittedAt: limitStatus.checkedAt,
    });

    return { replayed: false as const, application };
});

const respondToApplicationLimitError = (res: Response, error: ApplicationSubmissionLimitError) =>
    res.status(429).json({
        message: `This device has reached its daily application limit of ${APPLICATION_SUBMISSION_LIMIT}. You can submit again after ${formatApplicationLimitReset(error.resetAt)}.`,
        resetAt: error.resetAt.toISOString(),
    });

const getApplicationRequestMetadata = (req: Request, res: Response) => {
    const idempotencyKey = z.uuid().safeParse(req.get("Idempotency-Key"));
    const deviceId = res.locals.applicationDeviceId;
    if (!idempotencyKey.success) {
        return { error: "A valid Idempotency-Key header is required." } as const;
    }
    if (typeof deviceId !== "string") {
        return { error: "Unable to identify this device. Please refresh and try again." } as const;
    }

    return {
        idempotencyKey: idempotencyKey.data,
        deviceId,
        ipAddress: req.ip ?? req.socket.remoteAddress ?? null,
    } as const;
};

const findStudentDuplicateFields = async (tx: ApplicationTransaction, application: Pick<z.infer<typeof studentSubmissionSchema>, "email" | "studentId" | "studentLRN">) => {
    const duplicateFields: string[] = [];

    if (await hasRegisteredEmail(tx, application.email)) duplicateFields.push("email");
    if (await tx.query.users.findFirst({ where: eq(users.studentId, application.studentId), columns: { id: true } })) duplicateFields.push("student ID");
    if (await tx.query.users.findFirst({ where: eq(users.studentLRN, application.studentLRN), columns: { id: true } })) duplicateFields.push("LRN");

    return duplicateFields;
};

const findAdminDuplicateFields = async (tx: ApplicationTransaction, application: Pick<z.infer<typeof adminSubmissionSchema>, "email" | "employeeId">) => {
    const duplicateFields: string[] = [];

    if (await hasRegisteredEmail(tx, application.email)) duplicateFields.push("email");
    if (
        await hasDuplicateEmployeeId(tx, application.employeeId) ||
        await tx.query.attendanceOfficers.findFirst({ where: eq(attendanceOfficers.employeeId, application.employeeId), columns: { id: true } })
    ) duplicateFields.push("employee ID");

    return duplicateFields;
};


export const checkRegisteredAccountDuplicates = async (req: Request, res: Response) => {
    const type = parseType(typeof req.query.type === "string" ? req.query.type : "");

    if (!type) return res.status(400).json({ message: "Application type must be student or admin." });

    try {
        if (type === "student") {
            const parsed = studentDuplicateFieldsSchema.safeParse({
                email: req.query.email,
                studentId: req.query.studentId,
                studentLRN: req.query.studentLRN,
            });

            if (!parsed.success) {
                return res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Invalid duplicate-check information." });
            }

            const duplicateFields = await db.transaction((tx) => findStudentDuplicateFields(tx, parsed.data));
            return res.json({ duplicateFields });
        }

        const parsed = adminSubmissionSchema.pick({ email: true, employeeId: true }).safeParse({
            email: req.query.email,
            employeeId: req.query.employeeId,
        });

        if (!parsed.success) {
            return res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Invalid duplicate-check information." });
        }

        const duplicateFields = await db.transaction((tx) => findAdminDuplicateFields(tx, parsed.data));
        return res.json({ duplicateFields });
    }
    catch (error) {
        console.error("Unable to check registered account duplicates:", error);
        return res.status(500).json({ message: "Unable to check for duplicate information." });
    }
};

export const getApplicationSubmissionLimit = async (_req: Request, res: Response) => {
    const deviceId = res.locals.applicationDeviceId;
    if (typeof deviceId !== "string") {
        return res.status(500).json({ message: "Unable to identify this device. Please refresh and try again." });
    }

    try {
        const status = await db.transaction((tx) => getApplicationSubmissionLimitStatus(tx, deviceId));
        const remaining = Math.max(0, APPLICATION_SUBMISSION_LIMIT - status.submissionCount);
        return res.json({
            limit: APPLICATION_SUBMISSION_LIMIT,
            submissionCount: status.submissionCount,
            remaining,
            resetAt: status.resetAt.toISOString(),
            message: remaining === 0
                ? "You have reached the daily application limit."
                : null,
        });
    } catch (error) {
        console.error("Unable to check the daily application submission limit:", error);
        return res.status(500).json({ message: "Unable to check the daily submission limit. Please try again." });
    }
};

export const submitStudentApplication = async (req: Request, res: Response) => {
    const parsed = studentSubmissionSchema.safeParse(req.body);

    if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Invalid student application." });
    }

    const { profilePicture, idPicture } = getApplicationImages(req);

    if (!profilePicture) return res.status(400).json({ message: "A 2x2 profile picture is required." });
    if (!idPicture) return res.status(400).json({ message: "Student ID picture is required." });

    if (!supportedImage(profilePicture)) {
        return res.status(400).json({ message: "The uploaded profile picture is not a valid JPEG, PNG, or WebP image." });
    }
    if (!supportedImage(idPicture)) {
        return res.status(400).json({ message: "The uploaded ID picture is not a valid JPEG, PNG, or WebP image." });
    }

    const application = parsed.data;

    if (application.password !== application.confirmPassword) {
        return res.status(400).json({ message: "Passwords do not match." });
    }

    const requestMetadata = getApplicationRequestMetadata(req, res);
    if ("error" in requestMetadata) return res.status(400).json({ message: requestMetadata.error });
    const previousSubmission = await findPreviousSubmission(requestMetadata.deviceId, requestMetadata.idempotencyKey);
    if (previousSubmission) {
        if (previousSubmission.applicationType !== "student") {
            return res.status(409).json({ message: "This submission key has already been used for a different application." });
        }
        return res.status(200).json({ message: "This application was already submitted." });
    }

    let duplicateFields: string[];
    try {
        duplicateFields = await db.transaction((tx) => findStudentDuplicateFields(tx, application));
    }
    catch (error) {
        return res.status(500).json({ message: "Unable to validate the application. Please try again." });
    }

    if (duplicateFields.length) {
        return res.status(409).json({
            message: `A registered account already uses: ${duplicateFields.join(", ")}.`,
            duplicateFields,
        });
    }


    const passwordHash = await hashPassword(application.password);

    let profilePictureUrl: string | null = null;
    let idPictureUrl: string | null = null;
    try {
        const result = await createApplicationWithinDailyLimit({
            ...requestMetadata,
            type: "student",
            createApplication: async (tx) => {
                await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`application:${application.email}`})::bigint)`);
                const duplicateFields = await findStudentDuplicateFields(tx, application);
                if (duplicateFields.length) throw new DuplicateAccountError(duplicateFields);

                profilePictureUrl = await uploadApplicationProfilePicture(profilePicture);
                idPictureUrl = await uploadApplicationIdPicture(idPicture);
                const [created] = await tx.insert(studentApplications).values({
                    username: application.username,
                    firstName: application.firstName,
                    middleName: application.middleName,
                    lastName: application.lastName,
                    email: application.email,
                    password: passwordHash,
                    studentId: application.studentId,
                    studentLRN: application.studentLRN,
                    studentStrand: application.studentStrand,
                    studentSection: application.studentSection,
                    profilePictureUrl,
                    idPictureUrl,
                }).returning({ id: studentApplications.id, status: studentApplications.status });
                return created!;
            },
        });

        if (result.replayed) {
            return res.status(200).json({ message: "This application was already submitted." });
        }
        return res.status(201).json({ message: "Student application submitted for review.", application: result.application });
    }
    catch (error) {
        if (profilePictureUrl) {
            try {
                await deleteApplicationProfilePicture(profilePictureUrl);
            }
            catch (cleanupError) {
                console.error("Unable to clean up an unused student application profile picture:", cleanupError);
            }
        }

        if (idPictureUrl) {
            try {
                await deleteApplicationIdPicture(idPictureUrl);
            }
            catch (cleanupError) {
                console.error("Unable to clean up an unused student application picture:", cleanupError);
            }
        }

        if (error instanceof ApplicationSubmissionLimitError) {
            return respondToApplicationLimitError(res, error);
        }
        if (error instanceof IdempotencyKeyConflictError) {
            return res.status(409).json({ message: "This submission key has already been used for a different application." });
        }
        if (error instanceof DuplicateAccountError) {
            return res.status(409).json({
                message: error.message,
                duplicateFields: error.duplicateFields,
            });
        }

        if (isUniqueViolation(error)) {
            console.error("Unexpected unique constraint conflict while creating student application:", error);
            const duplicateFields = getUniqueViolationFields(error);

            return res.status(409).json({ message: duplicateFields.length ? `Duplicate value detected for: ${duplicateFields.join(", ")}.` : "The application could not be saved because a unique value conflicted.",
                ...(duplicateFields.length ? { duplicateFields } : {}),
            });
        }

        console.error("Unable to submit student application:", error);
        return res.status(500).json({ message: "Unable to submit the student application. Please try again." });
    }
};


export const submitAdminApplication = async (req: Request, res: Response) => {
    const parsed = adminSubmissionSchema.safeParse(req.body);

    if (!parsed.success) {
        return res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Invalid admin application." });
    }

    const { profilePicture, idPicture } = getApplicationImages(req);
    if (!profilePicture) return res.status(400).json({ message: "A 2x2 profile picture is required." });
    if (!idPicture) return res.status(400).json({ message: "Admin ID picture is required." });
    if (!supportedImage(profilePicture)) {
        return res.status(400).json({ message: "The uploaded profile picture is not a valid JPEG, PNG, or WebP image." });
    }
    if (!supportedImage(idPicture)) {
        return res.status(400).json({ message: "The uploaded ID picture is not a valid JPEG, PNG, or WebP image." });
    }

    const application = parsed.data;
    if (application.password !== application.confirmPassword) {
        return res.status(400).json({ message: "Passwords do not match." });
    }

    const requestMetadata = getApplicationRequestMetadata(req, res);
    if ("error" in requestMetadata) return res.status(400).json({ message: requestMetadata.error });
    const previousSubmission = await findPreviousSubmission(requestMetadata.deviceId, requestMetadata.idempotencyKey);
    if (previousSubmission) {
        if (previousSubmission.applicationType !== "admin") {
            return res.status(409).json({ message: "This submission key has already been used for a different application." });
        }
        return res.status(200).json({ message: "This application was already submitted." });
    }

    let duplicateFields: string[];
    try {
        duplicateFields = await db.transaction((tx) => findAdminDuplicateFields(tx, application));
    }
    catch (error) {
        console.error("Unable to validate admin application duplicates:", error);
        return res.status(500).json({ message: "Unable to validate the application. Please try again." });
    }
    if (duplicateFields.length) {
        return res.status(409).json({ message: `A registered account already uses: ${duplicateFields.join(", ")}.`, duplicateFields });
    }

    const passwordHash = await hashPassword(application.password);

    let profilePictureUrl: string | null = null;
    let idPictureUrl: string | null = null;
    try {
        const result = await createApplicationWithinDailyLimit({
            ...requestMetadata,
            type: "admin",
            createApplication: async (tx) => {
                await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`application:${application.email}`})::bigint)`);
                const duplicateFields = await findAdminDuplicateFields(tx, application);
                if (duplicateFields.length) throw new DuplicateAccountError(duplicateFields);

                profilePictureUrl = await uploadApplicationProfilePicture(profilePicture);
                idPictureUrl = await uploadApplicationIdPicture(idPicture);
                const [created] = await tx.insert(adminApplications).values({
                    username: application.username,
                    firstName: application.firstName,
                    middleName: application.middleName,
                    lastName: application.lastName,
                    email: application.email,
                    employeeId: application.employeeId,
                    password: passwordHash,
                    profilePictureUrl,
                    idPictureUrl,
                }).returning({ id: adminApplications.id, status: adminApplications.status });
                return created!;
            },
        });

        if (result.replayed) {
            return res.status(200).json({ message: "This application was already submitted." });
        }
        return res.status(201).json({ message: "Admin application submitted for review.", application: result.application });
    }
    catch (error) {
        if (profilePictureUrl) {
            try {
                await deleteApplicationProfilePicture(profilePictureUrl);
            }
            catch (cleanupError) {
                console.error("Unable to clean up an unused admin application profile picture:", cleanupError);
            }
        }

        if (idPictureUrl) {
            try {
                await deleteApplicationIdPicture(idPictureUrl);
            }
            catch (cleanupError) {
                console.error("Unable to clean up an unused admin application picture:", cleanupError);
            }
        }

        if (error instanceof ApplicationSubmissionLimitError) {
            return respondToApplicationLimitError(res, error);
        }
        if (error instanceof IdempotencyKeyConflictError) {
            return res.status(409).json({ message: "This submission key has already been used for a different application." });
        }
        if (error instanceof DuplicateAccountError) {
            return res.status(409).json({ message: error.message, duplicateFields: error.duplicateFields });
        }

        if (isUniqueViolation(error)) {
            console.error("Unexpected unique constraint conflict while creating admin application:", error);
            const duplicateFields = getUniqueViolationFields(error);

            return res.status(409).json({ message: duplicateFields.length ? `Duplicate value detected for: ${duplicateFields.join(", ")}.` : "The application could not be saved because a unique value conflicted.",
                ...(duplicateFields.length ? { duplicateFields } : {}),
            });
        }

        console.error("Unable to submit admin application:", error);
        return res.status(500).json({ message: "Unable to submit the admin application. Please try again." });
    }
};


const parseType = (value: string): ApplicationType | null =>
    value === "student" || value === "admin" ? value : null;

const parseStatus = (value: unknown): ApplicationStatus | undefined =>
    value === "pending" || value === "approved" || value === "rejected" ? value : undefined;

const getRouteParam = (req: Request, key: "type" | "id") => {
    const value = req.params[key];
    return Array.isArray(value) ? value[0] : value;
};


const toPublicApplication = (application: typeof studentApplications.$inferSelect | typeof adminApplications.$inferSelect) => {
    const { password: _password, ...safeApplication } = application;
    return {
        ...safeApplication,
        profilePictureUrl: application.profilePictureUrl
            ? generateProfilePictureSASUrl(application.profilePictureUrl)
            : null,
        idPictureUrl: application.idPictureUrl ? generateProfilePictureSASUrl(application.idPictureUrl) : null,
    };
};


export const listApplications = async (req: AuthenticatedRequest, res: Response) => {
    const type = parseType(getRouteParam(req, "type") ?? "");
    if (!type) return res.status(404).json({ message: "Application type not found." });
    
    const status = req.query.status === "all" ? undefined : parseStatus(req.query.status);
    if (req.query.status && req.query.status !== "all" && !status) {
        return res.status(400).json({ message: "Invalid application status filter." });
    }
    
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    try {
        const applications = type === "student"
            ? await db.query.studentApplications.findMany({
                where: and(
                    status ? eq(studentApplications.status, status) : undefined,
                    search ? or(
                        ilike(studentApplications.username, `%${search}%`),
                        ilike(studentApplications.email, `%${search}%`),
                        ilike(studentApplications.studentId, `%${search}%`),
                        ilike(studentApplications.studentLRN, `%${search}%`),
                    ) : undefined,
                ),
                orderBy: [desc(studentApplications.submittedAt)],
            })
            : await db.query.adminApplications.findMany({
                where: and(
                    status ? eq(adminApplications.status, status) : undefined,
                    search ? or(
                        ilike(adminApplications.username, `%${search}%`),
                        ilike(adminApplications.employeeId, `%${search}%`),
                        ilike(adminApplications.email, `%${search}%`),
                    ) : undefined,
                ),
                orderBy: [desc(adminApplications.submittedAt)],
            });
        return res.json({ applications: applications.map(toPublicApplication) });
    }
    catch (error) {
        console.error("Unable to list applications:", error);
        return res.status(500).json({ message: "Unable to retrieve applications." });
    }
};

export const getApplicationDetails = async (req: AuthenticatedRequest, res: Response) => {
    const type = parseType(getRouteParam(req, "type") ?? "");

    if (!type) return res.status(404).json({ message: "Application type not found." });

    const id = getRouteParam(req, "id");
    if (!id) return res.status(400).json({ message: "Application ID is required." });

    try {
        const application = type === "student" ? await db.query.studentApplications.findFirst({ where: eq(studentApplications.id, id) }) : await db.query.adminApplications.findFirst({ where: eq(adminApplications.id, id) });

        if (!application) return res.status(404).json({ message: "Application not found." });

        return res.json({ application: toPublicApplication(application) });
    }
    catch (error) {
        console.error("Unable to retrieve application details:", error);
        return res.status(500).json({ message: "Unable to retrieve application details." });
    }
};


export const approveApplication = async (req: AuthenticatedRequest, res: Response) => {
    const type = parseType(getRouteParam(req, "type") ?? "");
    if (!type) return res.status(404).json({ message: "Application type not found." });

    const id = getRouteParam(req, "id");
    if (!id) return res.status(400).json({ message: "Application ID is required." });

    const reviewerId = req.user?.id;
    if (!reviewerId) return res.status(401).json({ message: "Authentication is required." });

    try {
        const { account, approvalEmail } = await db.transaction(async (tx) => {
            if (type === "student") {
                await tx.execute(sql`select id from student_applications where id = ${id} for update`);

                const application = await tx.query.studentApplications.findFirst({
                    where: eq(studentApplications.id, id),
                });

                if (!application) throw new Error("APPLICATION_NOT_FOUND");
                if (application.status !== "pending") throw new Error("APPLICATION_ALREADY_REVIEWED");
                await assertNotSelfReview(tx, reviewerId, req.user?.email, application.email);

                await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`application:${application.email}`})::bigint)`);

                if (!application.profilePictureUrl) throw new Error("PROFILE_PICTURE_MISSING");

                const duplicateFields: string[] = [];
                if (await hasAccountEmailConflict(tx, application.email)) duplicateFields.push("email");
                if (await tx.query.users.findFirst({ where: eq(users.studentId, application.studentId), columns: { id: true }, })) duplicateFields.push("Student ID");
                if (await tx.query.users.findFirst({ where: eq(users.studentLRN, application.studentLRN), columns: { id: true }, })) duplicateFields.push("LRN");
                if (duplicateFields.length) throw new DuplicateAccountError(duplicateFields);

                const hashedPassword = await toStoredPassword(application.password);

                const [created] = await tx.insert(users).values({
                    username: application.username,
                    firstName: application.firstName,
                    middleName: application.middleName,
                    lastName: application.lastName,
                    email: application.email,
                    password: hashedPassword,
                    role: "user",
                    studentId: application.studentId,
                    studentLRN: application.studentLRN,
                    studentStrand: application.studentStrand,
                    studentSection: application.studentSection,
                    profilePictureUrl: application.profilePictureUrl,
                }).returning({
                    id: users.id,
                    username: users.username,
                    email: users.email,
                    role: users.role,
                });

                await tx.update(studentApplications).set({
                    status: "approved",
                    reviewedBy: reviewerId,
                    reviewedAt: new Date(),
                }).where(eq(studentApplications.id, application.id));

                return {
                    account: created,
                    approvalEmail: {
                        role: "student" as const,
                        email: application.email,
                        name: application.username,
                        loginId: application.studentId,
                    },
                };
            }

            await tx.execute(sql`select id from admin_applications where id = ${id} for update`);
            const application = await tx.query.adminApplications.findFirst({ where: eq(adminApplications.id, id)});

            if (!application) throw new Error("APPLICATION_NOT_FOUND");
            if (application.status !== "pending") throw new Error("APPLICATION_ALREADY_REVIEWED");
            await assertNotSelfReview(tx, reviewerId, req.user?.email, application.email);

            await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`application:${application.email}`})::bigint)`);

            if (!application.profilePictureUrl) throw new Error("PROFILE_PICTURE_MISSING");

            const duplicateFields: string[] = [];
            if (await hasAccountEmailConflict(tx, application.email)) duplicateFields.push("email");
            if (duplicateFields.length) throw new DuplicateAccountError(duplicateFields);

            const hashedPassword = await toStoredPassword(application.password);

            const [created] = await tx.insert(users).values({
                username: application.username,
                firstName: application.firstName,
                middleName: application.middleName,
                lastName: application.lastName,
                email: application.email,
                password: hashedPassword,
                employeeId: application.employeeId,
                role: "admin",
                profilePictureUrl: application.profilePictureUrl,
            }).returning({
                id: users.id,
                username: users.username,
                employeeId: users.employeeId,
                email: users.email,
                role: users.role,
            });

            await tx.update(adminApplications).set({
                status: "approved",
                reviewedBy: reviewerId,
                reviewedAt: new Date(),
            }).where(eq(adminApplications.id, application.id));

            return {
                account: created,
                approvalEmail: {
                    role: "admin" as const,
                    email: application.email,
                    name: application.username,
                    loginId: application.employeeId,
                },
            };
        });

        await sendAccountApprovedEmail(
            approvalEmail.role,
            approvalEmail.email,
            approvalEmail.name,
            approvalEmail.loginId,
        ).catch((error) => {
            console.error("Error sending account approved email:", error);
        });

        return res.json({ message: "Application approved and account created.", user: account });
    }
    catch (error) {
        if (error instanceof Error && error.message === "APPLICATION_NOT_FOUND") {
            return res.status(404).json({ message: "Application not found." });
        }
        if (error instanceof SelfApprovalError) {
            return res.status(403).json({ message: "You cannot approve your own application." });
        }
        if (error instanceof Error && error.message === "APPLICATION_ALREADY_REVIEWED") {
            return res.status(409).json({ message: "Only pending applications can be approved." });
        }
        if (error instanceof Error && error.message === "PROFILE_PICTURE_MISSING") {
            return res.status(409).json({ message: "This application has no profile picture and cannot be approved. Ask the applicant to submit a new application." });
        }
        if (error instanceof DuplicateAccountError) {
            return res.status(409).json({ message: error.message, duplicateFields: error.duplicateFields });
        }
        if (isUniqueViolation(error)) {
            const duplicateFields = getUniqueViolationFields(error);

            return res.status(409).json({
                message: duplicateFields.length ? `An account already uses: ${duplicateFields.join(", ")}.` : "An account already uses this application information.",
                ...(duplicateFields.length ? { duplicateFields } : {}),
            });
        }

        return res.status(500).json({ message: "Unable to approve the application." });
    }
};


const hasAccountEmailConflict = async ( tx: Parameters<Parameters<typeof db.transaction>[0]>[0], email: string ) => {
    const [[user], [officer]] = await Promise.all([
        tx.select({ id: users.id }).from(users).where(eq(sql`lower(${users.email})`, email.toLowerCase())).limit(1),
        tx.select({ id: attendanceOfficers.id }).from(attendanceOfficers).where(eq(sql`lower(${attendanceOfficers.email})`, email.toLowerCase())).limit(1),
    ]);
    return Boolean(user || officer);
};


export const rejectApplication = async (req: AuthenticatedRequest, res: Response) => {
    const type = parseType(getRouteParam(req, "type") ?? "");
    if (!type) return res.status(404).json({ message: "Application type not found." });
    const id = getRouteParam(req, "id");
    if (!id) return res.status(400).json({ message: "Application ID is required." });
    const parsed = rejectionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message ?? "A rejection reason is required." });

    try {
        const values = {
            status: "rejected" as const,
            rejectionReason: parsed.data.reason,
            reviewedBy: req.user!.id,
            reviewedAt: new Date(),
            rejectedAt: new Date(),
            rejectionEmailStatus: "queued",
        };

        const [application] = type === "student" ?
            await db.update(studentApplications).set(values)
                .where(and(eq(studentApplications.id, id), eq(studentApplications.status, "pending")))
                .returning({
                    id: studentApplications.id,
                    username: studentApplications.username,
                    email: studentApplications.email,
                    rejectionReason: studentApplications.rejectionReason,
                    idPictureUrl: studentApplications.idPictureUrl,
                    profilePictureUrl: studentApplications.profilePictureUrl,
                })
            :
            await db.update(adminApplications).set(values)
                .where(and(eq(adminApplications.id, id), eq(adminApplications.status, "pending")))
                .returning({
                    id: adminApplications.id,
                    username: adminApplications.username,
                    email: adminApplications.email,
                    rejectionReason: adminApplications.rejectionReason,
                    idPictureUrl: adminApplications.idPictureUrl,
                    profilePictureUrl: adminApplications.profilePictureUrl,
                });

        if (!application) return res.status(409).json({ message: "Only pending applications can be rejected." });

        const notification = await sendApplicationEmail(
            type,
            application.id,
            application.username,
            application.email,
            application.rejectionReason!,
        );

        const imageCleanup = await Promise.allSettled([
            application.idPictureUrl ? deleteApplicationIdPicture(application.idPictureUrl) : Promise.resolve(),
            application.profilePictureUrl ? deleteApplicationProfilePicture(application.profilePictureUrl) : Promise.resolve(),
        ]);
        const cleanupFields = {
            ...(imageCleanup[0].status === "fulfilled" ? { idPictureUrl: null } : {}),
            ...(imageCleanup[1].status === "fulfilled" ? { profilePictureUrl: null } : {}),
        };
        const imageCleanupError = imageCleanup
            .map((result, index) => result.status === "rejected"
                ? `${index === 0 ? "ID" : "Profile"} picture: ${result.reason instanceof Error ? result.reason.message : "Unknown Azure Blob Storage error."}`
                : null)
            .filter(Boolean)
            .join(" ");

        if (Object.keys(cleanupFields).length > 0) {
            if (type === "student") {
                await db.update(studentApplications).set(cleanupFields).where(eq(studentApplications.id, application.id));
            } else {
                await db.update(adminApplications).set(cleanupFields).where(eq(adminApplications.id, application.id));
            }
        }
        if (imageCleanupError) {
            console.error(`Unable to clean up images for rejected ${type} application ${application.id}:`, imageCleanupError);
        }

        return res.json({
            message: "Application rejected.",
            notificationStatus: notification.sent ? "sent" : "failed",
            notificationError: notification.error,
            imageCleanupStatus: imageCleanupError ? "failed" : "complete",
            imageCleanupError: imageCleanupError || undefined,
        });
    }
    catch (error) {
        console.error("Unable to reject application:", error);
        return res.status(500).json({ message: "Unable to reject the application." });
    }
};


export const retryRejectionEmail = async (req: AuthenticatedRequest, res: Response) => {
    const type = parseType(getRouteParam(req, "type") ?? "");
    if (!type) return res.status(404).json({ message: "Application type not found." });

    const id = getRouteParam(req, "id");
    if (!id) return res.status(400).json({ message: "Application ID is required." });

    const application = type === "student" ?
        await db.query.studentApplications.findFirst({ where: eq(studentApplications.id, id) })
        :
        await db.query.adminApplications.findFirst({ where: eq(adminApplications.id, id) });

    if (!application) {
        return res.status(404).json({ message: "Application not found." });
    }
    if (application.status !== "rejected" || !application.rejectionReason) {
        return res.status(409).json({ message: "Only rejected applications can receive a rejection notification." });
    }
    if (application.rejectionEmailStatus === "sent") {
        return res.status(409).json({ message: "The rejection email was already sent." });
    }

    const result = await sendApplicationEmail(
        type,
        application.id,
        application.username,
        application.email,
        application.rejectionReason,
    );

    return res.status(result.sent ? 200 : 502).json({
        message: result.sent ? "Rejection email sent." : result.error,
        notificationStatus: result.sent ? "sent" : "failed",
    });
};


export const deleteRejectedApplication = async (req: AuthenticatedRequest, res: Response) => {
    const type = parseType(getRouteParam(req, "type") ?? "");
    if (!type) return res.status(404).json({ message: "Application type not found." });

    const id = getRouteParam(req, "id");
    if (!id) return res.status(400).json({ message: "Application ID is required." });
    let application: typeof studentApplications.$inferSelect | typeof adminApplications.$inferSelect | undefined;

    try {
        application = type === "student"
            ? await db.query.studentApplications.findFirst({ where: eq(studentApplications.id, id) })
            : await db.query.adminApplications.findFirst({ where: eq(adminApplications.id, id) });
    }
    catch (error) {
        console.error("Unable to retrieve rejected application:", error);
        return res.status(500).json({ message: "Unable to retrieve the application for deletion." });
    }

    if (!application) {
        return res.status(404).json({ message: "Application not found." });
    }
    if (application.status !== "rejected") {
        return res.status(409).json({ message: "Only rejected applications can be permanently deleted." });
    }

    try {
        await Promise.all([
            application.idPictureUrl ? deleteApplicationIdPicture(application.idPictureUrl) : Promise.resolve(),
            application.profilePictureUrl
                ? deleteApplicationProfilePicture(application.profilePictureUrl)
                : Promise.resolve(),
        ]);
    }
    catch (error) {
        console.error("Unable to delete rejected application images:", error);
        return res.status(502).json({ message: "The application was kept because one or more images could not be deleted. Retry the deletion." });
    }

    try {
        const [deleted] = type === "student"
            ? await db.delete(studentApplications)
                .where(and(eq(studentApplications.id, application.id), eq(studentApplications.status, "rejected")))
                .returning({ id: studentApplications.id })
            : await db.delete(adminApplications)
                .where(and(eq(adminApplications.id, application.id), eq(adminApplications.status, "rejected")))
                .returning({ id: adminApplications.id });
        if (!deleted) return res.status(409).json({ message: "Application status changed; refresh and try again." });
        return res.json({ message: "Rejected application and its images were permanently deleted." });
    }
    catch (error) {
        console.error("Application images were deleted, but the rejected application record could not be deleted:", error);
        return res.status(500).json({ message: "The images were deleted, but the application record remains. Retry the deletion to finish cleanup." });
    }
};