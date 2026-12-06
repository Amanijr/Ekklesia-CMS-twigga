-- Attendance demography for QR / named records (visitor overlay model).
-- age_band: adult (18+) | child (under 18)
-- gender: female | male
ALTER TABLE "people" ADD COLUMN IF NOT EXISTS "gender" text;--> statement-breakpoint
ALTER TABLE "attendance_records" ADD COLUMN IF NOT EXISTS "age_band" text;--> statement-breakpoint
ALTER TABLE "attendance_records" ADD COLUMN IF NOT EXISTS "gender" text;
