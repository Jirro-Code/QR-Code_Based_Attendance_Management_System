ALTER TABLE "attendance_officers" ADD COLUMN "login_failed_attempts" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "attendance_officers" ADD COLUMN "login_locked_until" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "attendance_officers" ADD COLUMN "login_last_failed_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "attendance_officers" ADD COLUMN "otp_attempts" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "attendance_officers" ADD COLUMN "otp_locked_until" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "attendance_officers" ADD COLUMN "otp_last_attempt_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "password_reset_otp" ADD COLUMN "verified_at" timestamp with time zone;
--> statement-breakpoint
CREATE TABLE "officer_password_reset_otp" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "officer_id" uuid NOT NULL,
    "token" varchar(255) NOT NULL,
    "expires_at" timestamp with time zone NOT NULL,
    "resend_available_at" timestamp with time zone,
    "locked_until" timestamp with time zone,
    "verified_at" timestamp with time zone,
    "attempts" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "officer_password_reset_otp_officer_id_fk" FOREIGN KEY ("officer_id") REFERENCES "attendance_officers"("id") ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX "officer_password_reset_otp_officer_unique" ON "officer_password_reset_otp" USING btree ("officer_id");
