-- Phase 1 — pastoral content studio foundation + announcement_reads RLS hygiene.

-- Hygiene: announcement_reads was created without RLS in 0031.
ALTER TABLE "announcement_reads" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "announcement_reads" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
DROP POLICY IF EXISTS "announcement_reads_tenant_isolation" ON "announcement_reads";--> statement-breakpoint
CREATE POLICY "announcement_reads_tenant_isolation" ON "announcement_reads"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

CREATE TABLE "pastoral_content_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "pastoral_content_categories" ADD CONSTRAINT "pastoral_content_categories_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pastoral_content_categories_church_code_uidx" ON "pastoral_content_categories" USING btree ("church_id","code");--> statement-breakpoint

CREATE TABLE "pastoral_content_series" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"content_type" text,
	"cover_media_id" uuid,
	"status" text DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "pastoral_content_series" ADD CONSTRAINT "pastoral_content_series_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_content_series" ADD CONSTRAINT "pastoral_content_series_cover_media_id_media_assets_id_fk" FOREIGN KEY ("cover_media_id") REFERENCES "public"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pastoral_content_series_church_idx" ON "pastoral_content_series" USING btree ("church_id","status");--> statement-breakpoint

CREATE TABLE "pastoral_contents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"content_type" text NOT NULL,
	"title" text NOT NULL,
	"summary" text,
	"body" text,
	"body_format" text DEFAULT 'markdown' NOT NULL,
	"scripture_references" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"reflection_questions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"prayer_points" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"verse_text" text,
	"bible_translation" text,
	"speaker_name" text,
	"sermon_date" text,
	"author_label" text,
	"estimated_read_minutes" integer,
	"duration_seconds" integer,
	"cover_media_id" uuid,
	"category_id" uuid,
	"series_id" uuid,
	"organisational_unit_id" uuid,
	"source_kind" text DEFAULT 'native' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"show_in_home" boolean DEFAULT true NOT NULL,
	"show_in_spiritual_growth" boolean DEFAULT true NOT NULL,
	"reactions_enabled" boolean DEFAULT true NOT NULL,
	"comments_enabled" boolean DEFAULT true NOT NULL,
	"replies_enabled" boolean DEFAULT true NOT NULL,
	"scheduled_publish_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"unpublished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "pastoral_contents" ADD CONSTRAINT "pastoral_contents_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_contents" ADD CONSTRAINT "pastoral_contents_cover_media_id_media_assets_id_fk" FOREIGN KEY ("cover_media_id") REFERENCES "public"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_contents" ADD CONSTRAINT "pastoral_contents_category_id_pastoral_content_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."pastoral_content_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_contents" ADD CONSTRAINT "pastoral_contents_series_id_pastoral_content_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "public"."pastoral_content_series"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_contents" ADD CONSTRAINT "pastoral_contents_organisational_unit_id_organisational_units_id_fk" FOREIGN KEY ("organisational_unit_id") REFERENCES "public"."organisational_units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pastoral_contents_church_status_idx" ON "pastoral_contents" USING btree ("church_id","status");--> statement-breakpoint
CREATE INDEX "pastoral_contents_church_type_idx" ON "pastoral_contents" USING btree ("church_id","content_type");--> statement-breakpoint
CREATE INDEX "pastoral_contents_church_series_idx" ON "pastoral_contents" USING btree ("church_id","series_id");--> statement-breakpoint

CREATE TABLE "pastoral_content_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"content_id" uuid NOT NULL,
	"media_asset_id" uuid NOT NULL,
	"role" text DEFAULT 'attachment' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "pastoral_content_media" ADD CONSTRAINT "pastoral_content_media_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_content_media" ADD CONSTRAINT "pastoral_content_media_content_id_pastoral_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."pastoral_contents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_content_media" ADD CONSTRAINT "pastoral_content_media_media_asset_id_media_assets_id_fk" FOREIGN KEY ("media_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pastoral_content_media_content_idx" ON "pastoral_content_media" USING btree ("content_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "pastoral_content_media_content_asset_uidx" ON "pastoral_content_media" USING btree ("content_id","media_asset_id");--> statement-breakpoint

CREATE TABLE "pastoral_series_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"series_id" uuid NOT NULL,
	"content_id" uuid NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"day_number" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "pastoral_series_items" ADD CONSTRAINT "pastoral_series_items_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_series_items" ADD CONSTRAINT "pastoral_series_items_series_id_pastoral_content_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "public"."pastoral_content_series"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_series_items" ADD CONSTRAINT "pastoral_series_items_content_id_pastoral_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."pastoral_contents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pastoral_series_items_series_content_uidx" ON "pastoral_series_items" USING btree ("series_id","content_id");--> statement-breakpoint
CREATE INDEX "pastoral_series_items_series_idx" ON "pastoral_series_items" USING btree ("series_id","sort_order");--> statement-breakpoint

CREATE TABLE "pastoral_content_audiences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"content_id" uuid NOT NULL,
	"audience_type" text NOT NULL,
	"organisational_unit_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "pastoral_content_audiences" ADD CONSTRAINT "pastoral_content_audiences_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_content_audiences" ADD CONSTRAINT "pastoral_content_audiences_content_id_pastoral_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."pastoral_contents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_content_audiences" ADD CONSTRAINT "pastoral_content_audiences_organisational_unit_id_organisational_units_id_fk" FOREIGN KEY ("organisational_unit_id") REFERENCES "public"."organisational_units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pastoral_content_audiences_content_idx" ON "pastoral_content_audiences" USING btree ("content_id");--> statement-breakpoint

CREATE TABLE "pastoral_content_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"content_id" uuid NOT NULL,
	"version_no" integer NOT NULL,
	"snapshot" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "pastoral_content_versions" ADD CONSTRAINT "pastoral_content_versions_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_content_versions" ADD CONSTRAINT "pastoral_content_versions_content_id_pastoral_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."pastoral_contents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pastoral_content_versions_content_version_uidx" ON "pastoral_content_versions" USING btree ("content_id","version_no");--> statement-breakpoint

ALTER TABLE "pastoral_content_categories" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pastoral_content_categories" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "pastoral_content_categories_tenant_isolation" ON "pastoral_content_categories"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

ALTER TABLE "pastoral_content_series" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pastoral_content_series" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "pastoral_content_series_tenant_isolation" ON "pastoral_content_series"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

ALTER TABLE "pastoral_contents" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pastoral_contents" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "pastoral_contents_tenant_isolation" ON "pastoral_contents"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

ALTER TABLE "pastoral_content_media" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pastoral_content_media" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "pastoral_content_media_tenant_isolation" ON "pastoral_content_media"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

ALTER TABLE "pastoral_series_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pastoral_series_items" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "pastoral_series_items_tenant_isolation" ON "pastoral_series_items"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

ALTER TABLE "pastoral_content_audiences" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pastoral_content_audiences" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "pastoral_content_audiences_tenant_isolation" ON "pastoral_content_audiences"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

ALTER TABLE "pastoral_content_versions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pastoral_content_versions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "pastoral_content_versions_tenant_isolation" ON "pastoral_content_versions"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);
