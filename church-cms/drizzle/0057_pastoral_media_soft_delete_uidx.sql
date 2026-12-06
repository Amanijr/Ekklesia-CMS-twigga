-- Soft-deleted pastoral media rows must not block re-attaching the same asset
-- on autosave/PATCH (composer replace = soft-delete + insert).

DROP INDEX IF EXISTS "pastoral_content_media_content_asset_uidx";--> statement-breakpoint
CREATE UNIQUE INDEX "pastoral_content_media_content_asset_uidx" ON "pastoral_content_media" USING btree ("content_id","media_asset_id") WHERE "deleted_at" IS NULL;
