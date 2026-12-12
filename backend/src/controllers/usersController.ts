import type { Response } from "express";
import type  {AuthenticatedRequest} from "../middlewares/authToken.ts";
import { attendance, attendanceOfficers, officerPasswordResetOTP, users, passwordResetOTP, userRoleSchema } from "../db/schema.ts";
import { db } from "../db/connections.ts";
import { comparePassword, hashPassword } from "../utils/password.ts";
import { eq, and, or, ilike, desc, not, isNull, sql, inArray} from "drizzle-orm";
import z from "zod";
import { generateProfilePictureSASUrl, updateProfilePicture, uploadProfilePicture } from "../services/azureBlob.ts";
import { sendEmailUpdateEmail } from "../services/email.ts";
import { userStrandSchema } from "../db/schema.ts";
import { isValidStudentSection } from "../services/studentSections.ts";
import { getDeviceRestriction, prepareDeviceRequest, recordDeviceFailure, recordDeviceSuccess } from "../services/deviceSecurity.ts";
import { isValidEmployeeId } from "../services/officerValidation.ts";

const getPasswordLockMinutes = (attempts: number) => {
    if (attempts >= 17 && (attempts - 17) % 3 === 0) return 60;
    if (attempts === 14) return 30;
    if (attempts === 11) return 15;
    if (attempts === 8) return 10;
    if (attempts === 5) return 5;
    return 0;
};

const ATTEMPT_RESET_AFTER_MS = 4 * 24 * 60 * 60 * 1000;

const isEmployeeIdUniqueViolation = (error: unknown) => {
    let current = error;
    for (let depth = 0; depth < 4 && typeof current === "object" && current !== null; depth += 1) {
        if ("code" in current && current.code === "23505"
            && "constraint" in current && current.constraint === "users_employee_id_unique") {
            return true;
        }
        current = "cause" in current ? current.cause : null;
    }
    return false;
};

const hasEmailConflictForUser = async (
    tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
    email: string,
    userId: string,
) => {
    const normalizedEmail = email.trim().toLowerCase();
    const [[user], [officer]] = await Promise.all([
        tx.select({ id: users.id }).from(users)
            .where(and(eq(sql`lower(${users.email})`, normalizedEmail), not(eq(users.id, userId)))).limit(1),
        tx.select({ id: attendanceOfficers.id }).from(attendanceOfficers)
            .where(eq(sql`lower(${attendanceOfficers.email})`, normalizedEmail)).limit(1),
    ]);
    return Boolean(user || officer);
};

const hasValidDeviceCookie = (req: AuthenticatedRequest) =>
    typeof req.cookies?.device_id === "string" && /^[a-f0-9]{64}$/.test(req.cookies.device_id);

const getPasswordAttemptState = (user: {passwordChangeAttempts: number; passwordChangeLastAttemptAt: Date | null;}, now: Date) => {
    if ( user.passwordChangeLastAttemptAt && now.getTime() - user.passwordChangeLastAttemptAt.getTime() >= ATTEMPT_RESET_AFTER_MS) {
        return { attempts: 0, shouldReset: true };
    }
    return { attempts: user.passwordChangeAttempts, shouldReset: false };
};


export const getSelf = async (req: AuthenticatedRequest, res: Response) => {
    try{
        const userId = z.string().parse(req.user!.id);
        const user = await db.query.users.findFirst({
            where: eq(users.id, userId)
        });
        
        if(!user) {
            return res.status(404).json({message: "User not found"});
        }
        
        if(user.isArchived === true){
            return res.status(403).json({message: "User is archived"});
        }
        
        const {password, ...userWithoutPassword} = user;
        
        res.status(200).json({message: "User retrieved successfully", user: userWithoutPassword});
    }
    catch(e){
        if(e instanceof z.ZodError){
            console.error("Invalid user ID parameter:", e.issues);
            return res.status(400).json({message: "Invalid user ID parameter", errors: e.issues});
        }
        
        console.error("Error fetching user:", e);
        res.status(500).json({message: "Error fetching user"});
    }
}

export const getUserById = async (req: AuthenticatedRequest, res: Response) => {
    try{
        const userId = z.string().parse(req.params.id);
        const user = await db.query.users.findFirst({
            where: eq(users.id, userId)
        });
        
        if(!user) {
            return res.status(404).json({message: "User not found"});
        }
        
        const {password, ...userWithoutPassword} = user;
        
        res.status(200).json({message: "User retrieved successfully", user: userWithoutPassword});
    }
    catch(e){
        if(e instanceof z.ZodError){
            console.error("Invalid user ID parameter:", e.issues);
            return res.status(400).json({message: "Invalid user ID parameter", errors: e.issues});
        }
        console.error("Error fetching user:", e);
        res.status(500).json({message: "Error fetching user"});
    }
}

export const getProfilePictureById = async (req: AuthenticatedRequest, res: Response) => {
    try{
        const userId = z.string().parse(req.params.id);
        const user = await db.query.users.findFirst({
            where: eq(users.id, userId)
        });
        
        if(!user) {
            return res.status(404).json({message: "User not found"});
        }
        
        if(!user.profilePictureUrl) {
            return res.status(404).json({message: "Profile picture not found"});
        }
        
        const sasUrl = generateProfilePictureSASUrl(user.profilePictureUrl);
        res.status(200).json({message: "Profile picture retrieved successfully", url: sasUrl});
    }
    catch(e){
        console.error("Error fetching profile picture:", e);
        res.status(500).json({message: "Error fetching profile picture"});
    }
}

export const getAllUserByRole = async (req: AuthenticatedRequest, res: Response) => {
    try{
        const role = userRoleSchema.parse(req.params.role);
        
        const userList = await db.query.users.findMany({
            where: eq(users.role, role),
            orderBy: desc(users.updatedAt)
        });
        
        if(userList.length === 0){
            console.error("No users found for role:", role);
            return res.status(404).json({message: "No users found for role"});
        }
        
        const usersWithoutPasswords = userList.map(({password, ...userWithoutPassword}) => userWithoutPassword);
        
        res.status(200).json({message: "Users retrieved successfully", users: usersWithoutPasswords});
    }
    catch(e){
        if(e instanceof z.ZodError){
            console.error("Invalid role parameter:", e.issues);
            return res.status(400).json({message: "Invalid role parameter", errors: e.issues});
        }
        
        console.error("Error fetching users:", e);
        res.status(500).json({message: "Error fetching users"});
    }
}

export const getStudentGroups = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const query = z.object({
            archived: z.enum(["true", "false"]),
            strand: z.string().trim().min(1).optional(),
        }).parse(req.query);
        const archived = query.archived === "true";
        const strandName = sql<string>`coalesce(${users.studentStrand}::text, 'Unassigned')`;
        const whereConditions = [
            eq(users.role, "user"),
            eq(users.isArchived, archived),
        ];
        if (query.strand) {
            whereConditions.push(query.strand === "Unassigned"
                ? isNull(users.studentStrand)
                : eq(users.studentStrand, userStrandSchema.parse(query.strand)));
        }

        if (query.strand) {
            const sectionName = sql<string>`coalesce(nullif(btrim(${users.studentSection}), ''), 'Unassigned')`;
            const sectionGroups = await db.select({
                name: sectionName,
                studentCount: sql<number>`count(*)::int`,
            }).from(users)
                .where(and(...whereConditions))
                .groupBy(sectionName)
                .orderBy(sectionName);
            return res.status(200).json({ groups: sectionGroups });
        }

        const strandGroups = await db.select({
            name: strandName,
            studentCount: sql<number>`count(*)::int`,
        }).from(users)
            .where(and(...whereConditions))
            .groupBy(strandName)
            .orderBy(strandName);
        return res.status(200).json({ groups: strandGroups });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return res.status(400).json({ message: "Invalid student group filters", errors: error.issues });
        }
        console.error("Error fetching student groups:", error);
        return res.status(500).json({ message: "Error fetching student groups" });
    }
};

export const getStudentsByGroup = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const query = z.object({
            archived: z.enum(["true", "false"]),
            strand: z.string().trim().min(1),
            section: z.string().trim().min(1).optional(),
        }).parse(req.query);
        const strandCondition = query.strand === "Unassigned"
            ? isNull(users.studentStrand)
            : eq(users.studentStrand, userStrandSchema.parse(query.strand));
        const sectionCondition = query.section === "Unassigned"
            ? or(isNull(users.studentSection), sql`btrim(${users.studentSection}) = ''`)
            : query.section ? eq(users.studentSection, query.section) : undefined;
        const userList = await db.query.users.findMany({
            where: and(
                eq(users.role, "user"),
                eq(users.isArchived, query.archived === "true"),
                strandCondition,
                ...(sectionCondition ? [sectionCondition] : []),
            ),
            orderBy: desc(users.updatedAt),
        });
        const usersWithoutPasswords = userList.map(({ password, ...userWithoutPassword }) => userWithoutPassword);
        return res.status(200).json({ users: usersWithoutPasswords });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return res.status(400).json({ message: "Invalid student filters", errors: error.issues });
        }
        console.error("Error fetching students by group:", error);
        return res.status(500).json({ message: "Error fetching students by group" });
    }
};

export const searchStudents = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const query = z.object({
            archived: z.enum(["true", "false"]),
            search: z.string().trim().min(1),
        }).parse(req.query);
        const students = await db.query.users.findMany({
            where: and(
                eq(users.role, "user"),
                eq(users.isArchived, query.archived === "true"),
                or(
                    ilike(users.username, `%${query.search}%`),
                    ilike(users.studentId, `%${query.search}%`),
                    ilike(users.studentLRN, `%${query.search}%`),
                    ilike(users.email, `%${query.search}%`),
                ),
            ),
            orderBy: desc(users.updatedAt),
        });
        return res.status(200).json({
            users: students.map(({ password, ...student }) => student),
        });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return res.status(400).json({ message: "Invalid student search query", errors: error.issues });
        }
        console.error("Error searching students:", error);
        return res.status(500).json({ message: "Error searching students" });
    }
};

const updateStudentsArchiveStatus = async (req: AuthenticatedRequest, res: Response, isArchived: boolean) => {
    const ids = req.body.ids as string[];
    if (new Set(ids).size !== ids.length) {
        return res.status(400).json({ message: "Student IDs must be unique." });
    }

    try {
        const result = await db.transaction(async (tx) => {
            const eligibleStudents = await tx.select({ id: users.id }).from(users)
                .where(and(
                    inArray(users.id, ids),
                    eq(users.role, "user"),
                    eq(users.isArchived, !isArchived),
                ));
            if (eligibleStudents.length !== ids.length) return null;

            await tx.update(attendance)
                .set({ isArchivedByStudent: isArchived })
                .where(inArray(attendance.userId, ids));
            const updatedStudents = await tx.update(users)
                .set({ isArchived, updatedAt: new Date() })
                .where(and(
                    inArray(users.id, ids),
                    eq(users.role, "user"),
                    eq(users.isArchived, !isArchived),
                ))
                .returning({ id: users.id });
            return updatedStudents;
        });

        if (!result) {
            return res.status(409).json({ message: "One or more selected students are no longer eligible for this action." });
        }
        return res.status(200).json({
            message: isArchived ? "Students archived successfully." : "Students restored successfully.",
            updatedCount: result.length,
        });
    } catch (error) {
        console.error(`Error ${isArchived ? "archiving" : "restoring"} students:`, error);
        return res.status(500).json({ message: `Error ${isArchived ? "archiving" : "restoring"} students.` });
    }
};

export const archiveStudents = (req: AuthenticatedRequest, res: Response) =>
    updateStudentsArchiveStatus(req, res, true);

export const restoreStudents = (req: AuthenticatedRequest, res: Response) =>
    updateStudentsArchiveStatus(req, res, false);


export const searchUsers = async (req: AuthenticatedRequest, res: Response) => {
    try{
        const term = z.string().parse(req.query.search);
        
        const usersList = await db.query.users.findMany({
                where: and(
                    term ? or(
                        ilike(users.username, `%${term}%`),
                        ilike(users.studentId, `%${term}%`),
                        ilike(users.studentLRN, `%${term}%`),
                    ) : undefined
                ),
                orderBy: desc(users.updatedAt)
            }
        );
        
        if(usersList.length === 0){
            console.error("No users found matching the search query:", term);
            return res.status(404).json({message: "No users found matching the search query"});
        }
        
        const matchedUsers = usersList.map(({password, ...userWithoutPassword}) => userWithoutPassword);
        
        return res.status(200).json({message: "Users retrieved successfully", users: matchedUsers});
    }
    catch(e){
        if(e instanceof z.ZodError){
            console.error("Invalid search query:", e.issues);
            return res.status(400).json({message: "Invalid search query", errors: e.issues});
        }
        
        console.error("Error searching users:", e);
        res.status(500).json({message: "Error searching users"});
    }
}


export const updateUser = async (req: AuthenticatedRequest, res: Response) => {
    try {
        
        const updateUserSchema = z.object({
            username: z.string().min(1).optional(),
            firstName: z.string().min(1).optional(),
            middleName: z.string().optional(),
            lastName: z.string().min(1).optional(),
            email: z.string().email().optional(),
            studentId: z.string().min(1).optional(),
            studentLRN: z.string().min(1).optional(),
            studentStrand: userStrandSchema.optional(),
            studentSection: z.string().min(1).optional(),
            employeeId: z.preprocess(
                (value) => value === "" ? null : value,
                z.string().trim().regex(/^ICPSMB-\d{4}-\d{4}$/).nullable().optional(),
            ),
            password: z.string().min(6).optional(),
            currentPassword: z.string().min(1).optional(),
        });
        
        const userId = z.string().parse(req.params.id);
        const profilePicture = req.file;
        
        const body = updateUserSchema.parse(req.body ?? {});
        if (body.email) body.email = body.email.trim().toLowerCase();
        if (typeof body.employeeId === "string") body.employeeId = body.employeeId.trim().toUpperCase();
        const rawPassword = body.password;
        const safeBody = { ...body };
        delete safeBody.password;
        delete safeBody.currentPassword;
        const userPassword = rawPassword ? await hashPassword(rawPassword) : undefined;
        
        const existingUser = await db.query.users.findFirst({
            where: eq(users.id, userId),
        });
        if (!existingUser) {
            return res.status(404).json({ message: "User not found" });
        }
        if (body.employeeId !== undefined) {
            if (existingUser.role !== "admin") {
                return res.status(400).json({ message: "Employee IDs can only be set for admin accounts." });
            }
            if (body.employeeId !== null && !isValidEmployeeId(body.employeeId)) {
                return res.status(400).json({ message: "Employee ID must use ICPSMB-YYYY-NNNN with a year from 2014 through the current Philippine year." });
            }
        }
        if (existingUser.role === "user" && (body.studentStrand !== undefined || body.studentSection !== undefined)) {
            const strand = body.studentStrand ?? existingUser.studentStrand;
            const section = body.studentSection ?? existingUser.studentSection;
            if (!strand || !section || !isValidStudentSection(strand, section)) {
                return res.status(400).json({ message: "Choose a section that belongs to the selected strand." });
            }
        }
        
        const [emailConflict, officerEmailConflict, studentIdConflict, studentLRNConflict, employeeIdConflict] = await Promise.all([
            body.email
                ? db.query.users.findFirst({ where: and(not(eq(users.id, userId)), eq(sql`lower(${users.email})`, body.email.toLowerCase())) })
                : null,
            body.email
                ? db.query.attendanceOfficers.findFirst({ where: eq(sql`lower(${attendanceOfficers.email})`, body.email.toLowerCase()) })
                : null,
            body.studentId
                ? db.query.users.findFirst({ where: and(not(eq(users.id, userId)), eq(users.studentId, body.studentId)) })
                : null,
            body.studentLRN
                ? db.query.users.findFirst({ where: and(not(eq(users.id, userId)), eq(users.studentLRN, body.studentLRN)) })
                : null,
            body.employeeId
                ? db.query.users.findFirst({ where: and(not(eq(users.id, userId)), eq(users.employeeId, body.employeeId)) })
                : null,
        ]);
        
        const duplicateFields: string[] = [];
        if (emailConflict || officerEmailConflict) duplicateFields.push("email");
        if (studentIdConflict) duplicateFields.push("studentId");
        if (studentLRNConflict) duplicateFields.push("studentLRN");
        if (employeeIdConflict) duplicateFields.push("employeeId");
        
        if (duplicateFields.length > 0) {
            return res.status(409).json({
                message: `Duplicate data found for: ${duplicateFields.join(", ")}`,
                duplicateFields,
            });
        }
        
        const emailChanged = Boolean(body.email && body.email !== existingUser.email);
        if (emailChanged) {
            try {
                const result = await sendEmailUpdateEmail(body.email!, existingUser.username!);
                if (result.rejected.includes(body.email!)) {
                    return res.status(422).json({
                        message: "This email address could not be verified.",
                        field: "email"
                    });
                }
            }
            catch (e) {
                console.error("Error verifying updated email:", e);
                return res.status(500).json({ message: "Failed to verify the updated email address." });
            }
        }
        
        let newBlobName: string | undefined;
        if (profilePicture) {
            newBlobName = existingUser.profilePictureUrl
                ? await updateProfilePicture(existingUser.profilePictureUrl, profilePicture)
                : await uploadProfilePicture(profilePicture);
        }
        
        const transactionResult = await db.transaction(async (tx) => {
            if (emailChanged) {
                await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`application:${body.email!.trim().toLowerCase()}`})::bigint)`);
                if (await hasEmailConflictForUser(tx, body.email!, userId)) return { conflict: true as const };
                await tx
                    .delete(passwordResetOTP)
                    .where(eq(passwordResetOTP.userEmail, existingUser.email));
            }
            const [updated] = await tx
                .update(users)
                .set({
                    ...safeBody,
                    ...(userPassword && { password: userPassword }),
                    ...(newBlobName && { profilePictureUrl: newBlobName }),
                    ...(userPassword && { passwordChangeAttempts: 0, passwordChangeLockedUntil: null }),
                    ...(userPassword && { passwordChangeLastAttemptAt: null }),
                    studentStrand: body.studentStrand ?? existingUser.studentStrand,
                    studentSection: body.studentSection ?? existingUser.studentSection,
                    updatedAt: new Date(),
                })
                .where(eq(users.id, userId))
                .returning();
            return { conflict: false as const, updated };
        });
        if (transactionResult.conflict) {
            return res.status(409).json({ message: "Duplicate data found for: email", duplicateFields: ["email"] });
        }
        const updated = transactionResult.updated;
        
        if (!updated) {
            return res.status(500).json({ message: "Failed to update user" });
        }
        
        const { password, ...userWithoutPassword } = updated;
        res.status(200).json({ message: "User updated successfully", user: userWithoutPassword });
    } 
    catch (e) {
        if (isEmployeeIdUniqueViolation(e)) {
            return res.status(409).json({ message: "Duplicate data found for: employeeId", duplicateFields: ["employeeId"] });
        }
        if (e instanceof z.ZodError) {
            console.error("Invalid input:", e.issues);
            return res.status(400).json({ message: "Invalid input", errors: e.issues });
        }
        console.error("Error updating user:", e);
        res.status(500).json({ message: "Error updating user" });
    }
};

export const changePassword = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const usesLegacyAccountLockout = !hasValidDeviceCookie(req);
        const deviceId = await prepareDeviceRequest(req, res);
        const currentPassword = z.string().min(1).parse(req.body.currentPassword);
        const newPassword = z.string().min(6).parse(req.body.newPassword);
        const userId = z.string().parse(req.user!.id);
        const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
        
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }
        if (user.isArchived) {
            return res.status(403).json({ message: "This account is archived. Please contact the administrator." });
        }
        const deviceRestriction = await getDeviceRestriction(userId, deviceId, "change_password");
        if (deviceRestriction) {
            return res.status(423).json({
                message: "Too many password attempts from this device. Please try again later.",
                restrictedUntil: deviceRestriction.restrictedUntil?.toISOString(),
            });
        }
        
        const now = new Date();
        const attemptState = getPasswordAttemptState(user, now);
        if (attemptState.shouldReset) {
            await db.update(users).set({
                passwordChangeAttempts: 0,
                passwordChangeLockedUntil: null,
                passwordChangeLastAttemptAt: null
            }).where(eq(users.id, user.id));
            user.passwordChangeAttempts = 0;
            user.passwordChangeLockedUntil = null;
        }
        if (usesLegacyAccountLockout && user.passwordChangeLockedUntil && user.passwordChangeLockedUntil > now) {
            return res.status(423).json({
                message: "Password change is temporarily locked",
                lockedUntil: user.passwordChangeLockedUntil.toISOString()
            });
        }
        
        if (user.passwordChangeLockedUntil && user.passwordChangeLockedUntil <= now) {
            await db.update(users).set({
                passwordChangeLockedUntil: null
            }).where(eq(users.id, user.id));
        }
        
        if (currentPassword === newPassword) {
            return res.status(400).json({ message: "New password must be different from your old password." });
        }
        
        const isCurrentPasswordValid = await comparePassword(currentPassword, user.password);
        if (!isCurrentPasswordValid) {
            const deviceLockedUntil = await recordDeviceFailure({
                accountId: user.id,
                deviceId,
                ipAddress: req.ip ?? req.socket.remoteAddress ?? null,
                action: "change_password",
            });
            if (deviceLockedUntil) {
                return res.status(423).json({
                    message: "Too many password attempts from this device. Please try again later.",
                    restrictedUntil: deviceLockedUntil.toISOString(),
                });
            }
            const failedAttempts = attemptState.attempts + 1;
            const lockMinutes = getPasswordLockMinutes(failedAttempts);
            const lockedUntil = lockMinutes
                ? new Date(now.getTime() + lockMinutes * 60 * 1000)
                : null;
            
            if (usesLegacyAccountLockout) {
                await db.update(users).set({
                    passwordChangeAttempts: failedAttempts,
                    passwordChangeLockedUntil: lockedUntil,
                    passwordChangeLastAttemptAt: now
                }).where(eq(users.id, user.id));
            }
            
            if (lockedUntil) {
                return res.status(423).json({
                    message: `Too many incorrect attempts. Try again in ${lockMinutes} minutes.`,
                    lockedUntil: lockedUntil.toISOString()
                });
            }
            
            return res.status(401).json({
                message: "Current password is incorrect.",
                attemptsRemaining: Math.max(0, 5 - failedAttempts)
            });
        }
        
        const hashedPassword = await hashPassword(newPassword);
        await db.update(users).set({
            password: hashedPassword,
            passwordChangeAttempts: 0,
            passwordChangeLockedUntil: null,
            passwordChangeLastAttemptAt: null,
            updatedAt: now
        }).where(eq(users.id, user.id));
        await recordDeviceSuccess({
            accountId: user.id,
            deviceId,
            ipAddress: req.ip ?? req.socket.remoteAddress ?? null,
            action: "change_password",
        });
        
        return res.status(200).json({ message: "Password changed successfully" });
    }
    catch (e) {
        if (e instanceof z.ZodError) {
            return res.status(400).json({ message: "Invalid password data", errors: e.issues });
        }
        console.error("Error changing password:", e);
        return res.status(500).json({ message: "Error changing password" });
    }
};

export const verifyCurrentPassword = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const usesLegacyAccountLockout = !hasValidDeviceCookie(req);
        const deviceId = await prepareDeviceRequest(req, res);
        const currentPassword = z.string().min(1).parse(req.body.currentPassword);
        const userId = z.string().parse(req.user!.id);
        const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }
        const deviceRestriction = await getDeviceRestriction(userId, deviceId, "change_password");
        if (deviceRestriction) {
            return res.status(423).json({
                message: "Too many password attempts from this device. Please try again later.",
                restrictedUntil: deviceRestriction.restrictedUntil?.toISOString(),
            });
        }
        
        const now = new Date();
        const attemptState = getPasswordAttemptState(user, now);
        if (attemptState.shouldReset) {
            await db.update(users).set({
                passwordChangeAttempts: 0,
                passwordChangeLockedUntil: null,
                passwordChangeLastAttemptAt: null
            }).where(eq(users.id, user.id));
            user.passwordChangeAttempts = 0;
            user.passwordChangeLockedUntil = null;
        }
        if (usesLegacyAccountLockout && user.passwordChangeLockedUntil && user.passwordChangeLockedUntil > now) {
            return res.status(423).json({
                message: "Password change is temporarily locked",
                lockedUntil: user.passwordChangeLockedUntil.toISOString()
            });
        }
        
        const isValid = await comparePassword(currentPassword, user.password);
        if (!isValid) {
            const deviceLockedUntil = await recordDeviceFailure({
                accountId: user.id,
                deviceId,
                ipAddress: req.ip ?? req.socket.remoteAddress ?? null,
                action: "change_password",
            });
            if (deviceLockedUntil) {
                return res.status(423).json({
                    message: "Too many password attempts from this device. Please try again later.",
                    restrictedUntil: deviceLockedUntil.toISOString(),
                });
            }
            const failedAttempts = attemptState.attempts + 1;
            const lockMinutes = getPasswordLockMinutes(failedAttempts);
            const lockedUntil = lockMinutes ? new Date(now.getTime() + lockMinutes * 60 * 1000) : null;
            
            if (usesLegacyAccountLockout) {
                await db.update(users).set({
                    passwordChangeAttempts: failedAttempts,
                    passwordChangeLockedUntil: lockedUntil,
                    passwordChangeLastAttemptAt: now
                }).where(eq(users.id, user.id));
            }
            
            if (lockedUntil) {
                return res.status(423).json({
                    message: `Too many incorrect attempts. Try again in ${lockMinutes} minutes.`,
                    lockedUntil: lockedUntil.toISOString()
                });
            }
            return res.status(401).json({ message: "Current password is incorrect." });
        }
        
        await recordDeviceSuccess({
            accountId: user.id,
            deviceId,
            ipAddress: req.ip ?? req.socket.remoteAddress ?? null,
            action: "change_password",
        });
        return res.status(200).json({ message: "Current password confirmed" });
    }
    catch (e) {
        if (e instanceof z.ZodError) {
            return res.status(400).json({ message: "Invalid password data", errors: e.issues });
        }
        console.error("Error verifying current password:", e);
        return res.status(500).json({ message: "Error verifying current password" });
    }
};

export const getPasswordChangeStatus = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const userId = z.string().parse(req.user!.id);
        const usesLegacyAccountLockout = !hasValidDeviceCookie(req);
        const deviceId = await prepareDeviceRequest(req, res);
        const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }
        const deviceRestriction = await getDeviceRestriction(userId, deviceId, "change_password");
        const lockedUntil = deviceRestriction?.restrictedUntil?.toISOString()
            ?? (usesLegacyAccountLockout && user.passwordChangeLockedUntil && user.passwordChangeLockedUntil > new Date()
                ? user.passwordChangeLockedUntil.toISOString()
                : null);
        return res.status(200).json({
            lockedUntil,
            restrictedUntil: deviceRestriction?.restrictedUntil?.toISOString() ?? null
        });
    }
    catch (e) {
        console.error("Error fetching password change status:", e);
        return res.status(500).json({ message: "Error fetching password change status" });
    }
};

export const resetPassword = async (req: AuthenticatedRequest, res: Response) => {
    try {
        const email = z.string().email().parse(req.params.email);
        const newPassword = z.string().min(6).parse(req.body.password);
        const role = z.enum(["user", "admin", "officer"]).parse(req.body.role);
        const hashedPassword = await hashPassword(newPassword);
        const now = new Date();

        if (role === "officer") {
            const result = await db.transaction(async (tx) => {
                const [officer] = await tx.select().from(attendanceOfficers)
                    .where(eq(attendanceOfficers.email, email))
                    .for("update");
                if (!officer) return "not-found" as const;
                if (officer.isArchived) return "archived" as const;
                const [otp] = await tx.select().from(officerPasswordResetOTP)
                    .where(eq(officerPasswordResetOTP.officerId, officer.id))
                    .for("update");
                if (!otp) return "verification-required" as const;
                if (!otp.verifiedAt || otp.expiresAt <= now) return "verification-required" as const;
                await tx.update(attendanceOfficers).set({
                    password: hashedPassword,
                    loginFailedAttempts: 0,
                    loginLockedUntil: null,
                    loginLastFailedAt: null,
                    updatedAt: now,
                }).where(eq(attendanceOfficers.id, officer.id));
                await tx.delete(officerPasswordResetOTP).where(eq(officerPasswordResetOTP.id, otp.id));
                return "success" as const;
            });
            if (result === "not-found") return res.status(404).json({ message: "User not found" });
            if (result === "archived") return res.status(403).json({ message: "This account is archived. Please contact the administrator." });
            if (result === "verification-required") return res.status(403).json({ message: "Verify the password reset OTP before setting a new password." });
            return res.status(200).json({ message: "Password reset successfully" });
        }

        const result = await db.transaction(async (tx) => {
            const [otp] = await tx.select().from(passwordResetOTP)
                .where(eq(passwordResetOTP.userEmail, email))
                .for("update");
            if (!otp) return "verification-required" as const;
            if (!otp.verifiedAt || otp.expiresAt <= now) return "verification-required" as const;
            const [user] = await tx.select().from(users)
                .where(and(eq(users.email, email), eq(users.role, role)))
                .for("update");
            if (!user) return "not-found" as const;
            if (user.isArchived) return "archived" as const;
            await tx.update(users).set({ password: hashedPassword, updatedAt: now }).where(eq(users.id, user.id));
            await tx.delete(passwordResetOTP).where(eq(passwordResetOTP.id, otp.id));
            return "success" as const;
        });
        if (result === "not-found") return res.status(404).json({ message: "User not found" });
        if (result === "archived") return res.status(403).json({ message: "This account is archived. Please contact the administrator." });
        if (result === "verification-required") return res.status(403).json({ message: "Verify the password reset OTP before setting a new password." });
        return res.status(200).json({ message: "Password reset successfully" });
    } 
    catch (e) {
        if (e instanceof z.ZodError) {
            console.error("Invalid input for password reset:", e.issues);
            return res.status(400).json({ message: "Invalid input", errors: e.issues });
        }
        console.error("Error resetting user password:", e);
        res.status(500).json({ message: "Error resetting user password" });
    }
};

export const unarchiveUser = async (req: AuthenticatedRequest, res: Response) => {
    try{
        const userId = z.string().parse(req.params.id);
        
        const checkUser = await db.query.users.findFirst({
            where: eq(users.id, userId)
        });
        
        if(!checkUser) {
            console.error("User not found:", userId);
            return res.status(404).json({message: "User not found"});
        }
        
        if(checkUser?.isArchived === false){
            return res.status(400).json({message: "User is not archived"});
        }
        
        const [unarchivedUser] = await db.transaction(async (tx) => {
            await tx.update(attendance).set({ isArchivedByStudent: false }).where(eq(attendance.userId, userId)).returning();
            return await tx.update(users).set({ isArchived: false }).where(eq(users.id, userId)).returning();
        });
        
        res.status(200).json({message: "User unarchived successfully", user: unarchivedUser});
    }
    catch(e){
        if(e instanceof z.ZodError){
            console.error("Invalid user ID parameter:", e.issues);
            return res.status(400).json({message: "Invalid user ID parameter", errors: e.issues});
        }
        console.error("Error unarchiving user:", e);
        res.status(500).json({message: "Error unarchiving user"});
    }
}

export const archiveUser = async (req: AuthenticatedRequest, res: Response) => {
    try{
        const userId = z.string().parse(req.params.id);
        
        const checkUser = await db.query.users.findFirst({
            where: eq(users.id, userId)
        });
        
        if(!checkUser) {
            console.error("User not found:", userId);
            return res.status(404).json({message: "User not found"});
        }
        
        if(checkUser?.isArchived){
            return res.status(400).json({message: "User is already archived"});
        }
        
        const [archivedUser] = await db.transaction(async (tx) => {
            await tx.update(attendance).set({ isArchivedByStudent: true }).where(eq(attendance.userId, userId)).returning();
            return await tx.update(users).set({ isArchived: true }).where(eq(users.id, userId)).returning();
        });
        
        
        res.status(200).json({message: "User archived successfully", user: archivedUser});
    }
    catch(e){
        if(e instanceof z.ZodError){
            console.error("Invalid user ID parameter:", e.issues);
            return res.status(400).json({message: "Invalid user ID parameter", errors: e.issues});
        }
        console.error("Error archiving user:", e);
        res.status(500).json({message: "Error archiving user"});
    }
}