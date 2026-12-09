ALTER TABLE "events" ADD COLUMN "late_time" time;
UPDATE "events" SET "late_time" = "event_start_time" WHERE "late_time" IS NULL;