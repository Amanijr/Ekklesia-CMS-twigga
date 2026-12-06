-- Phase B5 — church-saved pastoral content templates.

CREATE TABLE "pastoral_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"name" text NOT NULL,
	"content_type" text NOT NULL,
	"payload" jsonb NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "pastoral_templates" ADD CONSTRAINT "pastoral_templates_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pastoral_templates_church_name_active_uidx" ON "pastoral_templates" USING btree ("church_id", lower("name")) WHERE "archived_at" IS NULL AND "deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "pastoral_templates_church_idx" ON "pastoral_templates" USING btree ("church_id", "updated_at");--> statement-breakpoint
ALTER TABLE "pastoral_templates" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pastoral_templates" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "pastoral_templates_tenant_isolation" ON "pastoral_templates"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);
