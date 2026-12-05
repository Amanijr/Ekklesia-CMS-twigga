-- Phase C — anonymous pastoral share events + public OG helper (no content leak).

CREATE TABLE "pastoral_share_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"content_id" uuid NOT NULL,
	"channel" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "pastoral_share_events" ADD CONSTRAINT "pastoral_share_events_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_share_events" ADD CONSTRAINT "pastoral_share_events_content_id_pastoral_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."pastoral_contents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pastoral_share_events_church_created_idx" ON "pastoral_share_events" USING btree ("church_id","created_at");--> statement-breakpoint
CREATE INDEX "pastoral_share_events_content_channel_idx" ON "pastoral_share_events" USING btree ("content_id","channel");--> statement-breakpoint
ALTER TABLE "pastoral_share_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pastoral_share_events" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "pastoral_share_events_tenant_isolation" ON "pastoral_share_events"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

-- Public OG lookup: church branding only — never title, body, or media of the post.
CREATE OR REPLACE FUNCTION pastoral_share_og(p_content_id uuid)
RETURNS TABLE (
  church_id uuid,
  church_name text,
  logo_media_id uuid
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT
    pc.church_id,
    ch.name,
    CASE
      WHEN jsonb_typeof(cs.settings -> 'branding') = 'object'
        AND nullif(trim(cs.settings #>> '{branding,logoMediaId}'), '') IS NOT NULL
        THEN (cs.settings #>> '{branding,logoMediaId}')::uuid
      WHEN nullif(trim(cs.settings ->> 'logoMediaId'), '') IS NOT NULL
        THEN (cs.settings ->> 'logoMediaId')::uuid
      ELSE NULL
    END AS logo_media_id
  FROM pastoral_contents pc
  INNER JOIN churches ch ON ch.id = pc.church_id AND ch.deleted_at IS NULL
  LEFT JOIN church_settings cs ON cs.church_id = pc.church_id
  WHERE pc.id = p_content_id
    AND pc.status = 'published'
    AND pc.deleted_at IS NULL
  LIMIT 1;
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION pastoral_share_og(uuid) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION pastoral_share_og(uuid) TO PUBLIC;
