ALTER TABLE "admin_applications" ADD COLUMN "profile_picture_url" varchar(500);--> statement-breakpoint
ALTER TABLE "student_applications" ADD COLUMN "profile_picture_url" varchar(500);--> statement-breakpoint
ALTER TABLE "admin_applications" ADD CONSTRAINT "admin_applications_profile_picture_url_unique" UNIQUE("profile_picture_url");--> statement-breakpoint
ALTER TABLE "student_applications" ADD CONSTRAINT "student_applications_profile_picture_url_unique" UNIQUE("profile_picture_url");