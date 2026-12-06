-- Phase E — moderated member posts (opt-in; never default-on).

CREATE TABLE "member_posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"body" text NOT NULL,
	"audience_type" text NOT NULL,
	"organisational_unit_id" uuid,
	"status" text NOT NULL,
	"decline_reason" text,
	"hold_reason" text,
	"published_at" timestamp with time zone,
	"edited_at" timestamp with time zone,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "member_posts" ADD CONSTRAINT "member_posts_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_posts" ADD CONSTRAINT "member_posts_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_posts" ADD CONSTRAINT "member_posts_organisational_unit_id_organisational_units_id_fk" FOREIGN KEY ("organisational_unit_id") REFERENCES "public"."organisational_units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "member_posts_church_status_idx" ON "member_posts" USING btree ("church_id","status","created_at");--> statement-breakpoint
CREATE INDEX "member_posts_church_person_idx" ON "member_posts" USING btree ("church_id","person_id","created_at");--> statement-breakpoint
CREATE INDEX "member_posts_church_published_idx" ON "member_posts" USING btree ("church_id","published_at");--> statement-breakpoint
ALTER TABLE "member_posts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "member_posts" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "member_posts_tenant_isolation" ON "member_posts"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

CREATE TABLE "member_post_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"post_id" uuid NOT NULL,
	"media_asset_id" uuid NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"alt_text" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "member_post_media" ADD CONSTRAINT "member_post_media_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_post_media" ADD CONSTRAINT "member_post_media_post_id_member_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."member_posts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_post_media" ADD CONSTRAINT "member_post_media_media_asset_id_media_assets_id_fk" FOREIGN KEY ("media_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "member_post_media_post_idx" ON "member_post_media" USING btree ("church_id","post_id","sort_order");--> statement-breakpoint
ALTER TABLE "member_post_media" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "member_post_media" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "member_post_media_tenant_isolation" ON "member_post_media"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

CREATE TABLE "member_post_reactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"post_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"reaction_code" text NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "member_post_reactions" ADD CONSTRAINT "member_post_reactions_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_post_reactions" ADD CONSTRAINT "member_post_reactions_post_id_member_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."member_posts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_post_reactions" ADD CONSTRAINT "member_post_reactions_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "member_post_reactions_person_post_uidx" ON "member_post_reactions" USING btree ("church_id","post_id","person_id");--> statement-breakpoint
CREATE INDEX "member_post_reactions_post_idx" ON "member_post_reactions" USING btree ("church_id","post_id");--> statement-breakpoint
ALTER TABLE "member_post_reactions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "member_post_reactions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "member_post_reactions_tenant_isolation" ON "member_post_reactions"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

CREATE TABLE "member_post_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"post_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"parent_id" uuid,
	"body" text NOT NULL,
	"status" text DEFAULT 'visible' NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "member_post_comments" ADD CONSTRAINT "member_post_comments_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_post_comments" ADD CONSTRAINT "member_post_comments_post_id_member_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."member_posts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_post_comments" ADD CONSTRAINT "member_post_comments_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "member_post_comments_post_idx" ON "member_post_comments" USING btree ("church_id","post_id","status");--> statement-breakpoint
CREATE INDEX "member_post_comments_parent_idx" ON "member_post_comments" USING btree ("parent_id");--> statement-breakpoint
ALTER TABLE "member_post_comments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "member_post_comments" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "member_post_comments_tenant_isolation" ON "member_post_comments"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

CREATE TABLE "member_post_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"post_id" uuid NOT NULL,
	"reporter_person_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" uuid,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "member_post_reports" ADD CONSTRAINT "member_post_reports_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_post_reports" ADD CONSTRAINT "member_post_reports_post_id_member_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."member_posts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_post_reports" ADD CONSTRAINT "member_post_reports_reporter_person_id_people_id_fk" FOREIGN KEY ("reporter_person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "member_post_reports_church_status_idx" ON "member_post_reports" USING btree ("church_id","status","created_at");--> statement-breakpoint
ALTER TABLE "member_post_reports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "member_post_reports" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "member_post_reports_tenant_isolation" ON "member_post_reports"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

CREATE TABLE "member_post_notices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"post_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"body" text NOT NULL,
	"read_at" timestamp with time zone,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "member_post_notices" ADD CONSTRAINT "member_post_notices_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_post_notices" ADD CONSTRAINT "member_post_notices_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_post_notices" ADD CONSTRAINT "member_post_notices_post_id_member_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."member_posts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "member_post_notices_person_unread_idx" ON "member_post_notices" USING btree ("church_id","person_id","read_at");--> statement-breakpoint
ALTER TABLE "member_post_notices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "member_post_notices" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "member_post_notices_tenant_isolation" ON "member_post_notices"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);
