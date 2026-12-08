CREATE TABLE "application_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"device_id" varchar(64) NOT NULL,
	"application_type" varchar(10) NOT NULL,
	"application_id" uuid NOT NULL,
	"idempotency_key" uuid NOT NULL,
	"ip_address" varchar(255),
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "application_submissions" ADD CONSTRAINT "application_submissions_device_id_device_registrations_device_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."device_registrations"("device_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "application_submissions_device_idempotency_unique" ON "application_submissions" USING btree ("device_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "application_submissions_device_submitted_idx" ON "application_submissions" USING btree ("device_id","submitted_at");