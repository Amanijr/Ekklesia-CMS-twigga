-- Phase 2 — pastoral media library metadata on media_assets.

ALTER TABLE "media_assets" ADD COLUMN "original_file_name" text;--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "content_sha256" text;--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "width_px" integer;--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "height_px" integer;--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "duration_seconds" integer;--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "processing_status" text DEFAULT 'ready' NOT NULL;--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
CREATE INDEX "media_assets_church_sha_idx" ON "media_assets" USING btree ("church_id","content_sha256");--> statement-breakpoint
CREATE INDEX "media_assets_church_kind_idx" ON "media_assets" USING btree ("church_id","kind");
