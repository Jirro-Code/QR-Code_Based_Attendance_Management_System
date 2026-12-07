ALTER TABLE "admin_applications" DROP CONSTRAINT "admin_applications_email_unique";--> statement-breakpoint
ALTER TABLE "admin_applications" DROP CONSTRAINT "admin_applications_username_unique";--> statement-breakpoint
ALTER TABLE "student_applications" DROP CONSTRAINT "student_applications_email_unique";--> statement-breakpoint
ALTER TABLE "student_applications" DROP CONSTRAINT "student_applications_id_unique";--> statement-breakpoint
ALTER TABLE "student_applications" DROP CONSTRAINT "student_applications_lrn_unique";--> statement-breakpoint
DROP INDEX "admin_applications_username_lower_unique";