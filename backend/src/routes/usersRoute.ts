import Router from "express";
import { authAdminToken, authToken } from "../middlewares/authToken.ts";
import { validateQuery, validateBody, validateParams} from "../middlewares/validation.ts";
import { getUserById, getAllUserByRole, getSelf, searchUsers, updateUser, changePassword, verifyCurrentPassword, getPasswordChangeStatus, resetPassword, archiveUser, unarchiveUser, getProfilePictureById, getStudentGroups, getStudentsByGroup, searchStudents, archiveStudents, restoreStudents } from "../controllers/usersController.ts";
import { userStrandSchema } from "../db/schema.ts";
import { upload } from "../middlewares/upload.ts";
import z from "zod";

const router = Router();


const searchSchema = z.object({
    search: z.string().min(1, "Search term must be at least 1 character long")
});


const updateUserSchema = z.object({
    username: z.string().optional(),
    firstName: z.string().min(1, "First name must be at least 1 character long").optional(),
    middleName: z.string().optional(),
    lastName: z.string().min(1, "Last name must be at least 1 character long").optional(),
    email: z.email("Invalid email address").optional(),
    studentId: z.string().optional(),
    studentLRN: z.string().optional(),
    studentStrand: userStrandSchema.optional(),
    studentSection: z.string().optional(),
    employeeId: z.preprocess(
        (value) => value === "" ? null : value,
        z.string().regex(/^ICPSMB-\d{4}-\d{4}$/, "Invalid Employee ID format.").nullable().optional(),
    ),
    password: z.string().min(6, "Password must be at least 6 characters long").optional(),
    currentPassword: z.string().min(1, "Current password is required").optional()
});


const uuidSchema = z.object({
    id: z.uuid("Invalid UUID format")
});

const studentGroupsQuerySchema = z.object({
    archived: z.enum(["true", "false"]),
    strand: z.string().trim().min(1).optional(),
});

const studentsByGroupQuerySchema = z.object({
    archived: z.enum(["true", "false"]),
    strand: z.string().trim().min(1),
    section: z.string().trim().min(1).optional(),
});

const studentSearchQuerySchema = z.object({
    archived: z.enum(["true", "false"]),
    search: z.string().trim().min(1),
});

const bulkStudentIdsSchema = z.object({
    ids: z.array(z.uuid("Invalid student ID")).min(1)
        .refine((ids) => new Set(ids).size === ids.length, "Student IDs must be unique."),
});

router.patch("/update-password/:email", validateParams(z.object({ email: z.string().email("Invalid email address") })), validateBody(z.object({
    password: z.string().min(6, "Password must be at least 6 characters long"),
    role: z.enum(["user", "admin", "officer"]),
})), resetPassword);

router.use(authToken);
router.get("/me", getSelf);
router.get("/profile-picture/:id", validateParams(uuidSchema), getProfilePictureById);
router.post("/change-password", validateBody(z.object({currentPassword: z.string().min(1), newPassword: z.string().min(6)})), changePassword);
router.post("/change-password/verify", validateBody(z.object({currentPassword: z.string().min(1)})), verifyCurrentPassword);
router.get("/change-password/status", getPasswordChangeStatus);


router.use(authAdminToken);
router.get("/userId/:id", validateParams(uuidSchema), getUserById);
router.get("/role/:role", getAllUserByRole);
router.get("/student-groups", validateQuery(studentGroupsQuerySchema), getStudentGroups);
router.get("/students-by-group", validateQuery(studentsByGroupQuerySchema), getStudentsByGroup);
router.get("/students/search", validateQuery(studentSearchQuerySchema), searchStudents);
router.patch("/students/archive-bulk", validateBody(bulkStudentIdsSchema), archiveStudents);
router.patch("/students/restore-bulk", validateBody(bulkStudentIdsSchema), restoreStudents);
router.get("/search", validateQuery(searchSchema), searchUsers);
router.put("/update/:id", upload.single("profilePicture"), validateParams(uuidSchema), validateBody(updateUserSchema), updateUser);
router.patch("/archive/:id", validateParams(uuidSchema), archiveUser);
router.patch("/unarchive/:id", validateParams(uuidSchema), unarchiveUser);


export default router;