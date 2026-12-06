-- Phase 8 — moderated pastoral engagement (reactions, comments, reports).

CREATE TABLE "pastoral_content_reactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"content_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"reaction_code" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "pastoral_content_reactions" ADD CONSTRAINT "pastoral_content_reactions_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_content_reactions" ADD CONSTRAINT "pastoral_content_reactions_content_id_pastoral_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."pastoral_contents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_content_reactions" ADD CONSTRAINT "pastoral_content_reactions_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pastoral_content_reactions_person_content_uidx" ON "pastoral_content_reactions" USING btree ("church_id","content_id","person_id");--> statement-breakpoint
CREATE INDEX "pastoral_content_reactions_content_idx" ON "pastoral_content_reactions" USING btree ("church_id","content_id");--> statement-breakpoint
ALTER TABLE "pastoral_content_reactions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pastoral_content_reactions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "pastoral_content_reactions_tenant_isolation" ON "pastoral_content_reactions"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

CREATE TABLE "pastoral_content_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"content_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"parent_id" uuid,
	"body" text NOT NULL,
	"status" text DEFAULT 'visible' NOT NULL,
	"moderated_by" uuid,
	"moderated_at" timestamp with time zone,
	"moderation_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "pastoral_content_comments" ADD CONSTRAINT "pastoral_content_comments_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_content_comments" ADD CONSTRAINT "pastoral_content_comments_content_id_pastoral_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."pastoral_contents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_content_comments" ADD CONSTRAINT "pastoral_content_comments_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pastoral_content_comments_content_idx" ON "pastoral_content_comments" USING btree ("church_id","content_id","status");--> statement-breakpoint
CREATE INDEX "pastoral_content_comments_parent_idx" ON "pastoral_content_comments" USING btree ("parent_id");--> statement-breakpoint
ALTER TABLE "pastoral_content_comments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pastoral_content_comments" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "pastoral_content_comments_tenant_isolation" ON "pastoral_content_comments"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

CREATE TABLE "pastoral_content_comment_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"comment_id" uuid NOT NULL,
	"reporter_person_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"resolved_by" uuid,
	"resolved_at" timestamp with time zone,
	"resolution_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "pastoral_content_comment_reports" ADD CONSTRAINT "pastoral_content_comment_reports_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_content_comment_reports" ADD CONSTRAINT "pastoral_content_comment_reports_comment_id_pastoral_content_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."pastoral_content_comments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_content_comment_reports" ADD CONSTRAINT "pastoral_content_comment_reports_reporter_person_id_people_id_fk" FOREIGN KEY ("reporter_person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pastoral_content_comment_reports_status_idx" ON "pastoral_content_comment_reports" USING btree ("church_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "pastoral_content_comment_reports_unique_uidx" ON "pastoral_content_comment_reports" USING btree ("church_id","comment_id","reporter_person_id");--> statement-breakpoint
ALTER TABLE "pastoral_content_comment_reports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pastoral_content_comment_reports" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "pastoral_content_comment_reports_tenant_isolation" ON "pastoral_content_comment_reports"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);
