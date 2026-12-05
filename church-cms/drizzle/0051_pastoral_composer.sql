-- Phase B2 — Pastoral composer: authoring unit, event/venue links, translations, ministry tags, venues.

CREATE TABLE "church_venues" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"name" text NOT NULL,
	"address_line" text,
	"notes" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "church_venues" ADD CONSTRAINT "church_venues_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "church_venues_church_name_uidx" ON "church_venues" USING btree ("church_id", lower("name")) WHERE "deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "church_venues_church_active_idx" ON "church_venues" USING btree ("church_id", "is_active");--> statement-breakpoint
ALTER TABLE "church_venues" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "church_venues" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "church_venues_tenant_isolation" ON "church_venues"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

ALTER TABLE "pastoral_contents" ADD COLUMN "authoring_unit_id" uuid;--> statement-breakpoint
ALTER TABLE "pastoral_contents" ADD COLUMN "event_id" uuid;--> statement-breakpoint
ALTER TABLE "pastoral_contents" ADD COLUMN "venue_id" uuid;--> statement-breakpoint
ALTER TABLE "pastoral_contents" ADD COLUMN "edited_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "pastoral_contents" ADD COLUMN "share_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "pastoral_contents" ADD COLUMN "primary_language" text DEFAULT 'en' NOT NULL;--> statement-breakpoint
ALTER TABLE "pastoral_contents" ADD CONSTRAINT "pastoral_contents_authoring_unit_id_organisational_units_id_fk" FOREIGN KEY ("authoring_unit_id") REFERENCES "public"."organisational_units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_contents" ADD CONSTRAINT "pastoral_contents_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_contents" ADD CONSTRAINT "pastoral_contents_venue_id_church_venues_id_fk" FOREIGN KEY ("venue_id") REFERENCES "public"."church_venues"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_contents" ADD CONSTRAINT "pastoral_contents_primary_language_check" CHECK ("primary_language" IN ('en', 'sw'));--> statement-breakpoint

-- Backfill authoring_unit from legacy organisational_unit_id when present.
UPDATE "pastoral_contents"
SET "authoring_unit_id" = "organisational_unit_id"
WHERE "authoring_unit_id" IS NULL AND "organisational_unit_id" IS NOT NULL;--> statement-breakpoint

CREATE TABLE "pastoral_content_translations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"content_id" uuid NOT NULL,
	"language" text NOT NULL,
	"title" text NOT NULL,
	"summary" text,
	"body" text,
	"verse_text" text,
	"prayer_points" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"reflection_questions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "pastoral_content_translations" ADD CONSTRAINT "pastoral_content_translations_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_content_translations" ADD CONSTRAINT "pastoral_content_translations_content_id_pastoral_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."pastoral_contents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_content_translations" ADD CONSTRAINT "pastoral_content_translations_language_check" CHECK ("language" IN ('sw'));--> statement-breakpoint
CREATE UNIQUE INDEX "pastoral_content_translations_content_lang_uidx" ON "pastoral_content_translations" USING btree ("content_id", "language") WHERE "deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "pastoral_content_translations_content_idx" ON "pastoral_content_translations" USING btree ("content_id");--> statement-breakpoint
ALTER TABLE "pastoral_content_translations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pastoral_content_translations" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "pastoral_content_translations_tenant_isolation" ON "pastoral_content_translations"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

CREATE TABLE "pastoral_content_ministry_tags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"content_id" uuid NOT NULL,
	"organisational_unit_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "pastoral_content_ministry_tags" ADD CONSTRAINT "pastoral_content_ministry_tags_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_content_ministry_tags" ADD CONSTRAINT "pastoral_content_ministry_tags_content_id_pastoral_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."pastoral_contents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_content_ministry_tags" ADD CONSTRAINT "pastoral_content_ministry_tags_organisational_unit_id_organisational_units_id_fk" FOREIGN KEY ("organisational_unit_id") REFERENCES "public"."organisational_units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pastoral_content_ministry_tags_pair_uidx" ON "pastoral_content_ministry_tags" USING btree ("content_id", "organisational_unit_id") WHERE "deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "pastoral_content_ministry_tags_content_idx" ON "pastoral_content_ministry_tags" USING btree ("content_id");--> statement-breakpoint
ALTER TABLE "pastoral_content_ministry_tags" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pastoral_content_ministry_tags" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "pastoral_content_ministry_tags_tenant_isolation" ON "pastoral_content_ministry_tags"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);
