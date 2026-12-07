CREATE TYPE "public"."application_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TABLE "admin_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"complete_name" varchar(255) NOT NULL,
	"username" varchar(255) NOT NULL,
	"email" varchar(255) NOT NULL,
	"password" varchar(255) NOT NULL,
	"id_picture_url" varchar(500) NOT NULL,
	"status" "application_status" DEFAULT 'pending' NOT NULL,
	"rejection_reason" text,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"rejected_at" timestamp with time zone,
	"rejection_email_status" varchar(16) DEFAULT 'not_sent' NOT NULL,
	"rejection_email_sent_at" timestamp with time zone,
	"rejection_email_last_attempt_at" timestamp with time zone,
	"rejection_email_attempts" integer DEFAULT 0 NOT NULL,
	"rejection_email_last_error" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_applications_id_picture_url_unique" UNIQUE("id_picture_url"),
	CONSTRAINT "admin_applications_email_unique" UNIQUE("email"),
	CONSTRAINT "admin_applications_username_unique" UNIQUE("username")
);
--> statement-breakpoint
CREATE TABLE "student_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"complete_name" varchar(255) NOT NULL,
	"email" varchar(255) NOT NULL,
	"password" varchar(255) NOT NULL,
	"student_id" varchar(13) NOT NULL,
	"student_LRN" varchar(12) NOT NULL,
	"studentStrand" "student_strand" NOT NULL,
	"student_section" varchar(255) NOT NULL,
	"id_picture_url" varchar(500) NOT NULL,
	"status" "application_status" DEFAULT 'pending' NOT NULL,
	"rejection_reason" text,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"rejected_at" timestamp with time zone,
	"rejection_email_status" varchar(16) DEFAULT 'not_sent' NOT NULL,
	"rejection_email_sent_at" timestamp with time zone,
	"rejection_email_last_attempt_at" timestamp with time zone,
	"rejection_email_attempts" integer DEFAULT 0 NOT NULL,
	"rejection_email_last_error" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_applications_id_picture_url_unique" UNIQUE("id_picture_url"),
	CONSTRAINT "student_applications_email_unique" UNIQUE("email"),
	CONSTRAINT "student_applications_id_unique" UNIQUE("student_id"),
	CONSTRAINT "student_applications_lrn_unique" UNIQUE("student_LRN")
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "admin_username" varchar(255);--> statement-breakpoint
ALTER TABLE "admin_applications" ADD CONSTRAINT "admin_applications_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_applications" ADD CONSTRAINT "student_applications_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "admin_applications_username_lower_unique" ON "admin_applications" USING btree (lower("username"));--> statement-breakpoint
CREATE INDEX "admin_applications_status_submitted_idx" ON "admin_applications" USING btree ("status","submitted_at");--> statement-breakpoint
CREATE INDEX "student_applications_status_submitted_idx" ON "student_applications" USING btree ("status","submitted_at");--> statement-breakpoint
CREATE UNIQUE INDEX "users_admin_username_lower_unique" ON "users" USING btree (lower("admin_username"));--> statement-breakpoint