-- P3 Church Projects lifecycle: publish/close + disposition audit fields.

ALTER TABLE "projects" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "closed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "closed_by_user_id" uuid;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "disposition_to_fund_id" uuid;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "disposition_note" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "disposition_journal_id" uuid;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "accountability_report" text;--> statement-breakpoint

ALTER TABLE "projects" ADD CONSTRAINT "projects_disposition_to_fund_id_funds_id_fk" FOREIGN KEY ("disposition_to_fund_id") REFERENCES "public"."funds"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_disposition_journal_id_journals_id_fk" FOREIGN KEY ("disposition_journal_id") REFERENCES "public"."journals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint

-- Existing active projects are already published.
UPDATE "projects"
SET "published_at" = COALESCE("published_at", "created_at")
WHERE "status" = 'active' AND "published_at" IS NULL;--> statement-breakpoint
