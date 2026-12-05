-- Phase 9 programmes + Phase 10 publication notices.

ALTER TABLE "pastoral_content_series" ADD COLUMN "duration_days" integer;--> statement-breakpoint
ALTER TABLE "pastoral_content_series" ADD COLUMN "notify_on_publish" boolean DEFAULT true NOT NULL;--> statement-breakpoint

CREATE TABLE "member_programme_enrolments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"series_id" uuid NOT NULL,
	"status" text DEFAULT 'enrolled' NOT NULL,
	"current_day_number" integer DEFAULT 1 NOT NULL,
	"completed_day_numbers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"enrolled_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "member_programme_enrolments" ADD CONSTRAINT "member_programme_enrolments_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_programme_enrolments" ADD CONSTRAINT "member_programme_enrolments_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_programme_enrolments" ADD CONSTRAINT "member_programme_enrolments_series_id_pastoral_content_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "public"."pastoral_content_series"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "member_programme_enrolments_person_series_uidx" ON "member_programme_enrolments" USING btree ("church_id","person_id","series_id");--> statement-breakpoint
CREATE INDEX "member_programme_enrolments_person_idx" ON "member_programme_enrolments" USING btree ("church_id","person_id");--> statement-breakpoint
ALTER TABLE "member_programme_enrolments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "member_programme_enrolments" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "member_programme_enrolments_tenant_isolation" ON "member_programme_enrolments"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

CREATE TABLE "pastoral_publication_notices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"content_id" uuid NOT NULL,
	"title" text NOT NULL,
	"summary" text,
	"published_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "pastoral_publication_notices" ADD CONSTRAINT "pastoral_publication_notices_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_publication_notices" ADD CONSTRAINT "pastoral_publication_notices_content_id_pastoral_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."pastoral_contents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pastoral_publication_notices_content_uidx" ON "pastoral_publication_notices" USING btree ("church_id","content_id");--> statement-breakpoint
CREATE INDEX "pastoral_publication_notices_church_idx" ON "pastoral_publication_notices" USING btree ("church_id","published_at");--> statement-breakpoint
ALTER TABLE "pastoral_publication_notices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pastoral_publication_notices" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "pastoral_publication_notices_tenant_isolation" ON "pastoral_publication_notices"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

CREATE TABLE "pastoral_publication_reads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"notice_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"read_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "pastoral_publication_reads" ADD CONSTRAINT "pastoral_publication_reads_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_publication_reads" ADD CONSTRAINT "pastoral_publication_reads_notice_id_pastoral_publication_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."pastoral_publication_notices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_publication_reads" ADD CONSTRAINT "pastoral_publication_reads_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pastoral_publication_reads_notice_person_uidx" ON "pastoral_publication_reads" USING btree ("notice_id","person_id");--> statement-breakpoint
ALTER TABLE "pastoral_publication_reads" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pastoral_publication_reads" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "pastoral_publication_reads_tenant_isolation" ON "pastoral_publication_reads"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

ALTER TABLE "communication_preferences" ADD COLUMN "pastoral_opt_in" boolean DEFAULT true NOT NULL;
