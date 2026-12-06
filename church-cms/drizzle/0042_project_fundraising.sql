-- P1 Church Projects fundraising: policy, verify→ledger, commitments, expense.projectId.

ALTER TABLE "projects" ADD COLUMN "code" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "contribution_policy" text DEFAULT 'voluntary' NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "owner_person_id" uuid;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "purpose" text;--> statement-breakpoint

UPDATE "projects"
SET "code" = 'PRJ-' || upper(replace(substring("id"::text, 1, 8), '-', ''))
WHERE "code" IS NULL;--> statement-breakpoint

ALTER TABLE "projects" ALTER COLUMN "code" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "projects_church_code_uidx" ON "projects" USING btree ("church_id","code");--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_owner_person_id_people_id_fk" FOREIGN KEY ("owner_person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint

ALTER TABLE "project_contributions" ADD COLUMN "status" text DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "project_contributions" ADD COLUMN "payment_reference" text;--> statement-breakpoint
ALTER TABLE "project_contributions" ADD COLUMN "payment_method" text;--> statement-breakpoint
ALTER TABLE "project_contributions" ADD COLUMN "recorded_by_user_id" uuid;--> statement-breakpoint
ALTER TABLE "project_contributions" ADD COLUMN "verified_by_user_id" uuid;--> statement-breakpoint
ALTER TABLE "project_contributions" ADD COLUMN "verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "project_contributions" ADD COLUMN "rejected_reason" text;--> statement-breakpoint
ALTER TABLE "project_contributions" ADD COLUMN "commitment_id" uuid;--> statement-breakpoint

UPDATE "project_contributions"
SET "status" = CASE WHEN "journal_id" IS NOT NULL THEN 'posted' ELSE 'pending' END,
    "recorded_by_user_id" = COALESCE("recorded_by_user_id", "created_by");--> statement-breakpoint

CREATE TABLE "project_commitments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"amount_minor" integer NOT NULL,
	"currency" text DEFAULT 'TZS' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"due_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "project_commitments" ADD CONSTRAINT "project_commitments_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_commitments" ADD CONSTRAINT "project_commitments_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_commitments_project_person_idx" ON "project_commitments" USING btree ("project_id","person_id");--> statement-breakpoint

ALTER TABLE "project_contributions" ADD CONSTRAINT "project_contributions_commitment_id_project_commitments_id_fk" FOREIGN KEY ("commitment_id") REFERENCES "public"."project_commitments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint

ALTER TABLE "expenses" ADD COLUMN "project_id" uuid;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint

ALTER TABLE "project_commitments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "project_commitments" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "project_commitments_tenant_isolation" ON "project_commitments"
  USING (EXISTS (
    SELECT 1 FROM "projects" p
    WHERE p."id" = "project_commitments"."project_id"
      AND p."church_id" = nullif(current_setting('app.church_id', true), '')::uuid
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM "projects" p
    WHERE p."id" = "project_commitments"."project_id"
      AND p."church_id" = nullif(current_setting('app.church_id', true), '')::uuid
  ));--> statement-breakpoint
