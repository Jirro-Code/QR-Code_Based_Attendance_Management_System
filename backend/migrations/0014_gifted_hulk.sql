CREATE TABLE "attendance_officers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"full_name" varchar(255) NOT NULL,
	"email" varchar(255) NOT NULL,
	"password" varchar(255) NOT NULL,
	"employee_id" varchar(13) NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attendance_officers_employee_id_unique" UNIQUE("employee_id")
);
--> statement-breakpoint
CREATE TABLE "event_attendance_officers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"officer_id" uuid NOT NULL,
	"assigned_by" uuid,
	"is_active" boolean DEFAULT true NOT NULL,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"removed_at" timestamp with time zone,
	CONSTRAINT "event_attendance_officers_event_officer_unique" UNIQUE("event_id","officer_id")
);
--> statement-breakpoint
ALTER TABLE "event_attendance_officers" ADD CONSTRAINT "event_attendance_officers_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_attendance_officers" ADD CONSTRAINT "event_attendance_officers_officer_id_attendance_officers_id_fk" FOREIGN KEY ("officer_id") REFERENCES "public"."attendance_officers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_attendance_officers" ADD CONSTRAINT "event_attendance_officers_assigned_by_users_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "attendance_officers_email_lower_unique" ON "attendance_officers" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "event_attendance_officers_officer_active_idx" ON "event_attendance_officers" USING btree ("officer_id","is_active");