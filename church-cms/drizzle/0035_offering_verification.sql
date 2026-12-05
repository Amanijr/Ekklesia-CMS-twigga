-- Phase 2 — income verification + tithe attribution on offerings.

ALTER TABLE "offerings" ADD COLUMN "status" text DEFAULT 'recorded' NOT NULL;--> statement-breakpoint
ALTER TABLE "offerings" ADD COLUMN "category_id" uuid;--> statement-breakpoint
ALTER TABLE "offerings" ADD COLUMN "financial_account_id" uuid;--> statement-breakpoint
ALTER TABLE "offerings" ADD COLUMN "payment_method" text;--> statement-breakpoint
ALTER TABLE "offerings" ADD COLUMN "reference" text;--> statement-breakpoint
ALTER TABLE "offerings" ADD COLUMN "person_id" uuid;--> statement-breakpoint
ALTER TABLE "offerings" ADD COLUMN "verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "offerings" ADD COLUMN "verified_by" uuid;--> statement-breakpoint
ALTER TABLE "offerings" ADD COLUMN "rejected_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "offerings" ADD COLUMN "rejected_by" uuid;--> statement-breakpoint
ALTER TABLE "offerings" ADD COLUMN "rejection_reason" text;--> statement-breakpoint

ALTER TABLE "offerings" ADD CONSTRAINT "offerings_category_id_finance_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."finance_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offerings" ADD CONSTRAINT "offerings_financial_account_id_financial_accounts_id_fk" FOREIGN KEY ("financial_account_id") REFERENCES "public"."financial_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offerings" ADD CONSTRAINT "offerings_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint

UPDATE "offerings"
SET "status" = 'posted'
WHERE "journal_id" IS NOT NULL AND "deleted_at" IS NULL;--> statement-breakpoint

CREATE INDEX "offerings_church_status_idx" ON "offerings" USING btree ("church_id","status");--> statement-breakpoint
CREATE INDEX "offerings_church_service_date_idx" ON "offerings" USING btree ("church_id","service_date");--> statement-breakpoint
CREATE INDEX "offerings_church_person_idx" ON "offerings" USING btree ("church_id","person_id");
