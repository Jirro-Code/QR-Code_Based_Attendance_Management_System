import { pgTable, uuid, varchar, text, timestamp, date, time, boolean, integer, unique, uniqueIndex, pgEnum, index} from "drizzle-orm/pg-core";
import { relations, sql} from "drizzle-orm";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import z from "zod";

const roleEnum = ["user", "admin"] as const;
const userStrandEnum = ["ICT", "HRCTO", "GAS", "HUMSS", "ABM", "STEM", "AAD"] as const;

export const userRoles = pgEnum("role", roleEnum);
export const userStrands = pgEnum("student_strand", userStrandEnum);
export const applicationStatuses = pgEnum("application_status", ["pending", "approved", "rejected"]);
export const securityAction = pgEnum("security_action", ["login", "change_password", "otp"]);
export const securityResult = pgEnum("security_result", ["success", "failure", "blocked"]);
export const userRoleSchema = z.enum(roleEnum, "Invalid user role");
export const userStrandSchema = z.enum(userStrandEnum, "Invalid student strand");


export const users = pgTable("users", {
    id: uuid("id").primaryKey().defaultRandom(),
    profilePictureUrl: varchar("profile_picture_url", { length: 500 }).unique(),
    username: varchar("username", { length: 255 }).notNull(),
    firstName: varchar("first_name", { length: 255 }).notNull(),
    middleName: varchar("middle_name", { length: 255 }),
    lastName: varchar("last_name", { length: 255 }).notNull(),
    employeeId: varchar("employee_id", { length: 16 }).unique(),
    email: varchar("email", { length: 255 }).notNull().unique(),
    password: varchar("password", { length: 255 }).notNull(),
    role: userRoles().notNull(),
    studentId: varchar("student_id", { length: 13 }).unique(),
    studentLRN: varchar("student_LRN", { length: 12 }).unique(),
    studentStrand: userStrands(),
    studentSection: varchar("student_section", { length: 255 }),
    isArchived: boolean("is_archived").notNull().default(false),
    otpAttempts: integer("otp_attempts").notNull().default(0),
    otpLockedUntil: timestamp("otp_locked_until", { withTimezone: true }),
    otpLastAttemptAt: timestamp("otp_last_attempt_at", { withTimezone: true }),
    passwordChangeAttempts: integer("password_change_attempts").notNull().default(0),
    passwordChangeLockedUntil: timestamp("password_change_locked_until", { withTimezone: true }),
    passwordChangeLastAttemptAt: timestamp("password_change_last_attempt_at", { withTimezone: true }),
    loginFailedAttempts: integer("login_failed_attempts").notNull().default(0),
    loginLockedUntil: timestamp("login_locked_until", { withTimezone: true }),
    loginLastFailedAt: timestamp("login_last_failed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const studentApplications = pgTable("student_applications", {
    id: uuid("id").primaryKey().defaultRandom(),
    username: varchar("username", { length: 255 }).notNull(),
    firstName: varchar("first_name", { length: 255 }).notNull(),
    middleName: varchar("middle_name", { length: 255 }),
    lastName: varchar("last_name", { length: 255 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    password: varchar("password", { length: 255 }).notNull(),
    studentId: varchar("student_id", { length: 13 }).notNull(),
    studentLRN: varchar("student_LRN", { length: 12 }).notNull(),
    studentStrand: userStrands().notNull(),
    studentSection: varchar("student_section", { length: 255 }).notNull(),
    profilePictureUrl: varchar("profile_picture_url", { length: 500 }).unique(),
    idPictureUrl: varchar("id_picture_url", { length: 500 }).unique(),
    status: applicationStatuses().notNull().default("pending"),
    rejectionReason: text("rejection_reason"),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    rejectedAt: timestamp("rejected_at", { withTimezone: true }),
    rejectionEmailStatus: varchar("rejection_email_status", { length: 16 }).notNull().default("not_sent"),
    rejectionEmailSentAt: timestamp("rejection_email_sent_at", { withTimezone: true }),
    rejectionEmailLastAttemptAt: timestamp("rejection_email_last_attempt_at", { withTimezone: true }),
    rejectionEmailAttempts: integer("rejection_email_attempts").notNull().default(0),
    rejectionEmailLastError: text("rejection_email_last_error"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
    uniqueIndex("student_applications_email_unique")
    .on(sql`lower(${table.email})`)
    .where(sql`${table.status} = 'pending'`),
]);

export const adminApplications = pgTable("admin_applications", {
    id: uuid("id").primaryKey().defaultRandom(),
    username: varchar("username", { length: 255 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    firstName: varchar("first_name", { length: 255 }).notNull(),
    middleName: varchar("middle_name", { length: 255 }),
    lastName: varchar("last_name", { length: 255 }).notNull(),
    employeeId: varchar("employeeId", { length: 16 }).notNull(),
    password: varchar("password", { length: 255 }).notNull(),
    profilePictureUrl: varchar("profile_picture_url", { length: 500 }).unique(),
    idPictureUrl: varchar("id_picture_url", { length: 500 }).unique(),
    status: applicationStatuses().notNull().default("pending"),
    rejectionReason: text("rejection_reason"),
    reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    rejectedAt: timestamp("rejected_at", { withTimezone: true }),
    rejectionEmailStatus: varchar("rejection_email_status", { length: 16 }).notNull().default("not_sent"),
    rejectionEmailSentAt: timestamp("rejection_email_sent_at", { withTimezone: true }),
    rejectionEmailLastAttemptAt: timestamp("rejection_email_last_attempt_at", { withTimezone: true }),
    rejectionEmailAttempts: integer("rejection_email_attempts").notNull().default(0),
    rejectionEmailLastError: text("rejection_email_last_error"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
    uniqueIndex("admin_applications_email_unique")
    .on(sql`lower(${table.email})`)
    .where(sql`${table.status} = 'pending'`),
]);


export const passwordResetOTP = pgTable("password_reset_otp", {
    id: uuid("id").primaryKey().defaultRandom(),
    userEmail: varchar("user_email", { length: 255 }).notNull().references(() => users.email, {
        onDelete: "cascade",
    }),
    tokenHash: varchar("token", { length: 255 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    resendAvailableAt: timestamp("resend_available_at", { withTimezone: true }),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});

export const deviceRegistrations = pgTable("device_registrations", {
    id: uuid("id").primaryKey().defaultRandom(),
    deviceId: varchar("device_id", { length: 64 }).notNull().unique(),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).defaultNow().notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).defaultNow().notNull(),
    lastIpAddress: varchar("last_ip_address", { length: 255 }),
    userAgent: varchar("user_agent", { length: 500 }),
});

export const applicationSubmissions = pgTable("application_submissions", {
    id: uuid("id").primaryKey().defaultRandom(),
    deviceId: varchar("device_id", { length: 64 }).notNull().references(() => deviceRegistrations.deviceId, { onDelete: "cascade" }),
    applicationType: varchar("application_type", { length: 10 }).notNull(),
    applicationId: uuid("application_id").notNull(),
    idempotencyKey: uuid("idempotency_key").notNull(),
    ipAddress: varchar("ip_address", { length: 255 }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
    uniqueIndex("application_submissions_device_idempotency_unique").on(table.deviceId, table.idempotencyKey),
    index("application_submissions_device_submitted_idx").on(table.deviceId, table.submittedAt),
]);

export const deviceRestrictions = pgTable("device_restrictions", {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id").references(() => users.id, { onDelete: "cascade" }),
    deviceId: varchar("device_id", { length: 64 }).notNull().references(() => deviceRegistrations.deviceId, { onDelete: "cascade" }),
    reason: varchar("reason", { length: 100 }).notNull(),
    failedAttempts: integer("failed_attempts").notNull().default(0),
    escalationLevel: integer("escalation_level").notNull().default(0),
    restrictedUntil: timestamp("restricted_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    }, (table) => [
    unique("device_restrictions_account_device_reason_unique").on(table.accountId, table.deviceId, table.reason),
    index("device_restrictions_until_idx").on(table.restrictedUntil),
]);

export const securityAttempts = pgTable("security_attempts", {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id").references(() => users.id, { onDelete: "set null" }),
    deviceId: varchar("device_id", { length: 64 }).notNull().references(() => deviceRegistrations.deviceId, { onDelete: "cascade" }),
    ipAddress: varchar("ip_address", { length: 255 }),
    action: securityAction("action").notNull(),
    result: securityResult("result").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    }, (table) => [
    index("security_attempts_device_created_idx").on(table.deviceId, table.createdAt),
    index("security_attempts_account_created_idx").on(table.accountId, table.createdAt),
]);


export const events = pgTable("events", {
    id: uuid("id").primaryKey().defaultRandom(),
    createdBy: uuid("created_by").references(() => users.id, {
        onDelete: "cascade",
    }).notNull(),
    eventName: varchar("event_name", { length: 255 }).notNull(),
    eventDescription: text("event_description"),
    eventLocation: varchar("event_location", { length: 255 }).notNull(),
    eventDate: date("event_date").notNull(),
    eventStartTime: time("event_start_time"),
    eventEndTime: time("event_end_time"),
    lateTime: time("late_time"),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    isArchived: boolean("is_archived").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
});

export const eventSpecification = pgTable("event_specification", {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event").references(() => events.id, {
        onDelete: "cascade",
    }).notNull(),
    institution: boolean("institution").default(false),
    ict: boolean("ict").default(false),
    hrcto: boolean("hrcto").default(false),
    gas: boolean("gas").default(false),
    humss: boolean("humss").default(false),
    abm: boolean("abm").default(false),
    stem: boolean("stem").default(false),
    aad: boolean("aad").default(false),
})


export const attendanceOfficers = pgTable("attendance_officers", {
    id: uuid("id").primaryKey().defaultRandom(),
    username: varchar("full_name", { length: 255 }).notNull(),
    firstName: varchar("first_name", { length: 255 }).notNull(),
    middleName: varchar("middle_name", { length: 255 }),
    lastName: varchar("last_name", { length: 255 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    password: varchar("password", { length: 255 }).notNull(),
    employeeId: varchar("employee_id", { length: 16 }).notNull().unique(),
    isArchived: boolean("is_archived").notNull().default(false),
    loginFailedAttempts: integer("login_failed_attempts").notNull().default(0),
    loginLockedUntil: timestamp("login_locked_until", { withTimezone: true }),
    loginLastFailedAt: timestamp("login_last_failed_at", { withTimezone: true }),
    otpAttempts: integer("otp_attempts").notNull().default(0),
    otpLockedUntil: timestamp("otp_locked_until", { withTimezone: true }),
    otpLastAttemptAt: timestamp("otp_last_attempt_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
    uniqueIndex("attendance_officers_email_lower_unique").on(sql`lower(${table.email})`),
]);

export const officerPasswordResetOTP = pgTable("officer_password_reset_otp", {
    id: uuid("id").primaryKey().defaultRandom(),
    officerId: uuid("officer_id").notNull().references(() => attendanceOfficers.id, {
        onDelete: "cascade",
    }),
    tokenHash: varchar("token", { length: 255 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    resendAvailableAt: timestamp("resend_available_at", { withTimezone: true }),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    attempts: integer("attempts").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
    uniqueIndex("officer_password_reset_otp_officer_unique").on(table.officerId),
]);

export const eventAttendanceOfficers = pgTable("event_attendance_officers", {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id").references(() => events.id, { onDelete: "cascade" }).notNull(),
    officerId: uuid("officer_id").references(() => attendanceOfficers.id, { onDelete: "restrict" }).notNull(),
    assignedBy: uuid("assigned_by").references(() => users.id, { onDelete: "set null" }),
    isActive: boolean("is_active").notNull().default(true),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).defaultNow().notNull(),
    removedAt: timestamp("removed_at", { withTimezone: true }),
}, (table) => [
    uniqueIndex("event_attendance_officers_active_unique").on(table.eventId, table.officerId).where(sql`${table.isActive} = true`),
    index("event_attendance_officers_officer_active_idx").on(table.officerId, table.isActive),
]);

export const eventLocations = pgTable("event_locations", {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 255 }).notNull(),
    normalizedName: varchar("normalized_name", { length: 255 }).notNull().unique(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});


export const attendance = pgTable("attendance", {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id").references(() => events.id, {
        onDelete: "cascade"
    }).notNull(),
    userId: uuid("user_id").references(() => users.id, {
        onDelete: "cascade"
    }).notNull(),
    attendedAt: timestamp("attended_at", { withTimezone: true }).defaultNow().notNull(),
    isLate: boolean("is_late").notNull().default(false),
    isArchivedByStudent: boolean("is_archived_by_student").notNull().default(false),
    isArchivedByEvent: boolean("is_archived_by_event").notNull().default(false),
    isArchived: boolean("is_archived").notNull().default(false),
    },
    (table) => [
        unique("attendance_user_event_unique").
        on(table.eventId, table.userId)
    ]
);


export const userRelations = relations(users, ({ many }) => ({
    events: many(events),
    attendance: many(attendance),
    passwordResetOTP: many(passwordResetOTP),
}));


export const passwordResetOTPRelations = relations(passwordResetOTP, ({ one }) => ({
    user: one(users, {
        fields: [passwordResetOTP.userEmail],
        references: [users.email],
    }),
}));


export const eventRelations = relations(events, ({ one, many }) => ({
    createdBy: one(users, {
        fields: [events.createdBy],
        references: [users.id],
    }),
    attendance: many(attendance),
}));


export const attendanceRelations = relations(attendance, ({ one }) => ({
    event: one(events, {
        fields: [attendance.eventId],
        references: [events.id],
    }),
    user: one(users, {
        fields: [attendance.userId],
        references: [users.id],
    }),
}));


export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type PasswordResetToken = typeof passwordResetOTP.$inferSelect;
export type NewPasswordResetToken = typeof passwordResetOTP.$inferInsert;
export type Event = typeof events.$inferSelect;
export type NewEvent = typeof events.$inferInsert;
export type AttendanceOfficer = typeof attendanceOfficers.$inferSelect;
export type NewAttendanceOfficer = typeof attendanceOfficers.$inferInsert;
export type EventAttendanceOfficer = typeof eventAttendanceOfficers.$inferSelect;
export type Attendance = typeof attendance.$inferSelect;
export type NewAttendance = typeof attendance.$inferInsert;


export const insertUserSchema = createInsertSchema(users).omit({ 
    id: true, createdAt: true, updatedAt: true 
});
export const selectUserSchema = createSelectSchema(users);
export const insertPasswordResetTokenSchema = createInsertSchema(passwordResetOTP).omit({
    id: true, createdAt: true
});
export const selectPasswordResetTokenSchema = createSelectSchema(passwordResetOTP);
export const insertEventSchema = createInsertSchema(events).omit({
    id: true, createdAt: true, updatedAt: true 
});
export const selectEventSchema = createSelectSchema(events);
export const insertAttendanceSchema = createInsertSchema(attendance).omit({
    id: true, attendedAt: true
});
export const selectAttendanceSchema = createSelectSchema(attendance);
