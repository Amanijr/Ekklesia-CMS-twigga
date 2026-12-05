-- Phase 7 — private member spiritual library (bookmarks, progress, reflections).
-- Person-scoped activity; no admin aggregate/list APIs.

CREATE TABLE "member_spiritual_bookmarks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"content_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "member_spiritual_bookmarks" ADD CONSTRAINT "member_spiritual_bookmarks_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_spiritual_bookmarks" ADD CONSTRAINT "member_spiritual_bookmarks_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_spiritual_bookmarks" ADD CONSTRAINT "member_spiritual_bookmarks_content_id_pastoral_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."pastoral_contents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "member_spiritual_bookmarks_person_content_uidx" ON "member_spiritual_bookmarks" USING btree ("church_id","person_id","content_id");--> statement-breakpoint
CREATE INDEX "member_spiritual_bookmarks_person_idx" ON "member_spiritual_bookmarks" USING btree ("church_id","person_id");--> statement-breakpoint
ALTER TABLE "member_spiritual_bookmarks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "member_spiritual_bookmarks" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "member_spiritual_bookmarks_tenant_isolation" ON "member_spiritual_bookmarks"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

CREATE TABLE "member_spiritual_progress" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"content_id" uuid NOT NULL,
	"status" text DEFAULT 'started' NOT NULL,
	"position_seconds" integer DEFAULT 0 NOT NULL,
	"last_media_asset_id" uuid,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "member_spiritual_progress" ADD CONSTRAINT "member_spiritual_progress_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_spiritual_progress" ADD CONSTRAINT "member_spiritual_progress_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_spiritual_progress" ADD CONSTRAINT "member_spiritual_progress_content_id_pastoral_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."pastoral_contents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_spiritual_progress" ADD CONSTRAINT "member_spiritual_progress_last_media_asset_id_media_assets_id_fk" FOREIGN KEY ("last_media_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "member_spiritual_progress_person_content_uidx" ON "member_spiritual_progress" USING btree ("church_id","person_id","content_id");--> statement-breakpoint
CREATE INDEX "member_spiritual_progress_person_idx" ON "member_spiritual_progress" USING btree ("church_id","person_id","status");--> statement-breakpoint
ALTER TABLE "member_spiritual_progress" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "member_spiritual_progress" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "member_spiritual_progress_tenant_isolation" ON "member_spiritual_progress"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

CREATE TABLE "member_spiritual_reflections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"content_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "member_spiritual_reflections" ADD CONSTRAINT "member_spiritual_reflections_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_spiritual_reflections" ADD CONSTRAINT "member_spiritual_reflections_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_spiritual_reflections" ADD CONSTRAINT "member_spiritual_reflections_content_id_pastoral_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."pastoral_contents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "member_spiritual_reflections_person_content_uidx" ON "member_spiritual_reflections" USING btree ("church_id","person_id","content_id");--> statement-breakpoint
CREATE INDEX "member_spiritual_reflections_person_idx" ON "member_spiritual_reflections" USING btree ("church_id","person_id");--> statement-breakpoint
ALTER TABLE "member_spiritual_reflections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "member_spiritual_reflections" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "member_spiritual_reflections_tenant_isolation" ON "member_spiritual_reflections"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);
