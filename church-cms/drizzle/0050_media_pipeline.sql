-- Phase B1 — media pipeline: pastoral media metadata, external video, resumable uploads.

ALTER TABLE "pastoral_content_media" ALTER COLUMN "media_asset_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "pastoral_content_media" ADD COLUMN "alt_text" text;--> statement-breakpoint
ALTER TABLE "pastoral_content_media" ADD COLUMN "aspect" text;--> statement-breakpoint
ALTER TABLE "pastoral_content_media" ADD COLUMN "focal_x" numeric(4, 3);--> statement-breakpoint
ALTER TABLE "pastoral_content_media" ADD COLUMN "focal_y" numeric(4, 3);--> statement-breakpoint
ALTER TABLE "pastoral_content_media" ADD COLUMN "poster_media_asset_id" uuid;--> statement-breakpoint
ALTER TABLE "pastoral_content_media" ADD COLUMN "external_provider" text;--> statement-breakpoint
ALTER TABLE "pastoral_content_media" ADD COLUMN "external_url" text;--> statement-breakpoint
ALTER TABLE "pastoral_content_media" ADD COLUMN "external_id" text;--> statement-breakpoint
ALTER TABLE "pastoral_content_media" ADD CONSTRAINT "pastoral_content_media_poster_media_asset_id_media_assets_id_fk" FOREIGN KEY ("poster_media_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_content_media" ADD CONSTRAINT "pastoral_content_media_aspect_check" CHECK ("aspect" IS NULL OR "aspect" IN ('16:9', '4:5', '1:1'));--> statement-breakpoint
ALTER TABLE "pastoral_content_media" ADD CONSTRAINT "pastoral_content_media_focal_x_check" CHECK ("focal_x" IS NULL OR ("focal_x" >= 0 AND "focal_x" <= 1));--> statement-breakpoint
ALTER TABLE "pastoral_content_media" ADD CONSTRAINT "pastoral_content_media_focal_y_check" CHECK ("focal_y" IS NULL OR ("focal_y" >= 0 AND "focal_y" <= 1));--> statement-breakpoint
ALTER TABLE "pastoral_content_media" ADD CONSTRAINT "pastoral_content_media_external_provider_check" CHECK ("external_provider" IS NULL OR "external_provider" IN ('youtube'));--> statement-breakpoint
ALTER TABLE "pastoral_content_media" ADD CONSTRAINT "pastoral_content_media_asset_or_external_check" CHECK ("media_asset_id" IS NOT NULL OR ("external_provider" IS NOT NULL AND "external_id" IS NOT NULL));--> statement-breakpoint

CREATE TABLE "media_upload_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"created_by" uuid NOT NULL,
	"file_name" text NOT NULL,
	"declared_content_type" text NOT NULL,
	"total_bytes" integer NOT NULL,
	"chunk_bytes" integer NOT NULL,
	"chunks_total" integer NOT NULL,
	"chunks_received" integer[] DEFAULT '{}'::integer[] NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"media_asset_id" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "media_upload_sessions" ADD CONSTRAINT "media_upload_sessions_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_upload_sessions" ADD CONSTRAINT "media_upload_sessions_media_asset_id_media_assets_id_fk" FOREIGN KEY ("media_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "media_upload_sessions_church_status_idx" ON "media_upload_sessions" USING btree ("church_id","status");--> statement-breakpoint
CREATE INDEX "media_upload_sessions_church_expires_idx" ON "media_upload_sessions" USING btree ("church_id","expires_at");--> statement-breakpoint
ALTER TABLE "media_upload_sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "media_upload_sessions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "media_upload_sessions_tenant_isolation" ON "media_upload_sessions"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);
