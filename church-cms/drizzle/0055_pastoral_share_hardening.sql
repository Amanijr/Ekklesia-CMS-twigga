-- Phase C review gap-close: channel CHECK + operational rate-limit table (not analytics).

ALTER TABLE "pastoral_share_events"
  ADD CONSTRAINT "pastoral_share_events_channel_check"
  CHECK ("channel" in ('copy_link', 'whatsapp', 'native'));--> statement-breakpoint

-- Person-scoped share attempt throttle only — never joined into analytics.
CREATE TABLE "pastoral_share_rate_limits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"content_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "pastoral_share_rate_limits" ADD CONSTRAINT "pastoral_share_rate_limits_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_share_rate_limits" ADD CONSTRAINT "pastoral_share_rate_limits_content_id_pastoral_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."pastoral_contents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_share_rate_limits" ADD CONSTRAINT "pastoral_share_rate_limits_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pastoral_share_rate_limits_person_content_created_idx" ON "pastoral_share_rate_limits" USING btree ("person_id","content_id","created_at");--> statement-breakpoint
ALTER TABLE "pastoral_share_rate_limits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pastoral_share_rate_limits" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "pastoral_share_rate_limits_tenant_isolation" ON "pastoral_share_rate_limits"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);
