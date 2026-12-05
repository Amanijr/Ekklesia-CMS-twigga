-- Phase 4 — Silent Ministry Partnerships (confidential).

CREATE TABLE "ministry_partnerships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"organisational_unit_id" uuid NOT NULL,
	"fund_id" uuid,
	"amount_minor" integer NOT NULL,
	"currency" text DEFAULT 'TZS' NOT NULL,
	"frequency" text NOT NULL,
	"custom_interval_days" integer,
	"starts_on" date NOT NULL,
	"ends_on" date,
	"payment_preference" text,
	"member_note" text,
	"finance_note" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"approved_at" timestamp with time zone,
	"approved_by" uuid,
	"rejected_at" timestamp with time zone,
	"rejected_by" uuid,
	"rejection_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "ministry_partnerships" ADD CONSTRAINT "ministry_partnerships_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ministry_partnerships" ADD CONSTRAINT "ministry_partnerships_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ministry_partnerships" ADD CONSTRAINT "ministry_partnerships_organisational_unit_id_organisational_units_id_fk" FOREIGN KEY ("organisational_unit_id") REFERENCES "public"."organisational_units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ministry_partnerships" ADD CONSTRAINT "ministry_partnerships_fund_id_funds_id_fk" FOREIGN KEY ("fund_id") REFERENCES "public"."funds"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ministry_partnerships_church_status_idx" ON "ministry_partnerships" USING btree ("church_id","status");--> statement-breakpoint
CREATE INDEX "ministry_partnerships_church_unit_idx" ON "ministry_partnerships" USING btree ("church_id","organisational_unit_id");--> statement-breakpoint
CREATE INDEX "ministry_partnerships_church_person_idx" ON "ministry_partnerships" USING btree ("church_id","person_id");--> statement-breakpoint

CREATE TABLE "partnership_contributions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"partnership_id" uuid NOT NULL,
	"amount_minor" integer NOT NULL,
	"currency" text DEFAULT 'TZS' NOT NULL,
	"paid_on" date NOT NULL,
	"payment_method" text,
	"reference" text,
	"note" text,
	"source" text DEFAULT 'member' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"recorded_by" uuid,
	"verified_at" timestamp with time zone,
	"verified_by" uuid,
	"rejected_at" timestamp with time zone,
	"rejected_by" uuid,
	"rejection_reason" text,
	"journal_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "partnership_contributions" ADD CONSTRAINT "partnership_contributions_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partnership_contributions" ADD CONSTRAINT "partnership_contributions_partnership_id_ministry_partnerships_id_fk" FOREIGN KEY ("partnership_id") REFERENCES "public"."ministry_partnerships"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partnership_contributions" ADD CONSTRAINT "partnership_contributions_journal_id_journals_id_fk" FOREIGN KEY ("journal_id") REFERENCES "public"."journals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "partnership_contributions_partnership_idx" ON "partnership_contributions" USING btree ("partnership_id","status");--> statement-breakpoint
CREATE INDEX "partnership_contributions_church_status_idx" ON "partnership_contributions" USING btree ("church_id","status");--> statement-breakpoint

ALTER TABLE "ministry_partnerships" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "ministry_partnerships" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "ministry_partnerships_tenant_isolation" ON "ministry_partnerships"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

ALTER TABLE "partnership_contributions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "partnership_contributions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "partnership_contributions_tenant_isolation" ON "partnership_contributions"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);
