-- Giving / Member Side Phase 1 — private notes, partnership due items,
-- financial query stubs, church-scoped member codes.

-- Membership display codes (unique per church; people remain global).
ALTER TABLE "memberships" ADD COLUMN "member_code" text;--> statement-breakpoint
CREATE UNIQUE INDEX "memberships_church_member_code_uidx" ON "memberships" USING btree ("church_id","member_code") WHERE "member_code" IS NOT NULL AND "deleted_at" IS NULL;--> statement-breakpoint

-- Member-only Sunday offering notes — never official finance / GL.
CREATE TABLE "member_private_offering_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"service_date" date NOT NULL,
	"service_label" text,
	"amount_minor" integer NOT NULL,
	"currency" text DEFAULT 'TZS' NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "member_private_offering_notes" ADD CONSTRAINT "member_private_offering_notes_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_private_offering_notes" ADD CONSTRAINT "member_private_offering_notes_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "member_private_offering_notes_person_idx" ON "member_private_offering_notes" USING btree ("church_id","person_id","service_date");--> statement-breakpoint

ALTER TABLE "member_private_offering_notes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "member_private_offering_notes" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "member_private_offering_notes_tenant_isolation" ON "member_private_offering_notes"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

-- Expected partnership installments (commitment ≠ income).
CREATE TABLE "partnership_due_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"partnership_id" uuid NOT NULL,
	"due_on" date NOT NULL,
	"amount_minor" integer NOT NULL,
	"currency" text DEFAULT 'TZS' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"period_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "partnership_due_items" ADD CONSTRAINT "partnership_due_items_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "partnership_due_items" ADD CONSTRAINT "partnership_due_items_partnership_id_ministry_partnerships_id_fk" FOREIGN KEY ("partnership_id") REFERENCES "public"."ministry_partnerships"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "partnership_due_items_period_uidx" ON "partnership_due_items" USING btree ("partnership_id","period_key") WHERE "deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "partnership_due_items_church_due_idx" ON "partnership_due_items" USING btree ("church_id","due_on","status");--> statement-breakpoint
CREATE INDEX "partnership_due_items_partnership_idx" ON "partnership_due_items" USING btree ("partnership_id","status");--> statement-breakpoint

ALTER TABLE "partnership_due_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "partnership_due_items" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "partnership_due_items_tenant_isolation" ON "partnership_due_items"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

ALTER TABLE "partnership_contributions" ADD COLUMN "due_item_id" uuid;--> statement-breakpoint
ALTER TABLE "partnership_contributions" ADD CONSTRAINT "partnership_contributions_due_item_id_partnership_due_items_id_fk" FOREIGN KEY ("due_item_id") REFERENCES "public"."partnership_due_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "partnership_contributions_due_item_idx" ON "partnership_contributions" USING btree ("due_item_id");--> statement-breakpoint

-- Member financial correction / query cases (workflow wired in Phase 8).
CREATE TABLE "member_financial_queries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"category" text NOT NULL,
	"subject_type" text,
	"subject_id" uuid,
	"message" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"resolution_note" text,
	"resolved_at" timestamp with time zone,
	"resolved_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "member_financial_queries" ADD CONSTRAINT "member_financial_queries_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_financial_queries" ADD CONSTRAINT "member_financial_queries_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "member_financial_queries_church_status_idx" ON "member_financial_queries" USING btree ("church_id","status");--> statement-breakpoint
CREATE INDEX "member_financial_queries_person_idx" ON "member_financial_queries" USING btree ("church_id","person_id");--> statement-breakpoint

ALTER TABLE "member_financial_queries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "member_financial_queries" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "member_financial_queries_tenant_isolation" ON "member_financial_queries"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);
