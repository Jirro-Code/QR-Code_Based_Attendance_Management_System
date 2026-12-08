ALTER TABLE "events" ADD COLUMN "event_end_time" time;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "ended_at" timestamp with time zone;