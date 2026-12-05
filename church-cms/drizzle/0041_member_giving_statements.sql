-- Phase 7 — member giving statement history (snapshot + regenerable PDF).

CREATE TABLE "member_giving_statements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"period_from" date NOT NULL,
	"period_to" date NOT NULL,
	"line_count" integer NOT NULL,
	"snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "member_giving_statements" ADD CONSTRAINT "member_giving_statements_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_giving_statements" ADD CONSTRAINT "member_giving_statements_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "member_giving_statements_person_idx" ON "member_giving_statements" USING btree ("church_id","person_id","generated_at");--> statement-breakpoint

ALTER TABLE "member_giving_statements" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "member_giving_statements" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "member_giving_statements_tenant_isolation" ON "member_giving_statements"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint
