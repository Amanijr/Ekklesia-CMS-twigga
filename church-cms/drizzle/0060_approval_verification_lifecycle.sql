-- Professional approval & verification lifecycle:
-- 1. Offering supporting slip/count-sheet media + verification note
-- 2. Expense payment proof media
-- 3. Approval request submission note + optional supporting media
-- 4. Per-user church-scoped workflow_notifications with RLS

ALTER TABLE "offerings" ADD COLUMN IF NOT EXISTS "verification_note" text;--> statement-breakpoint
ALTER TABLE "offerings" ADD COLUMN IF NOT EXISTS "attachment_media_id" uuid;--> statement-breakpoint
ALTER TABLE "expenses" ADD COLUMN IF NOT EXISTS "payment_attachment_media_id" uuid;--> statement-breakpoint
ALTER TABLE "approval_requests" ADD COLUMN IF NOT EXISTS "submission_note" text;--> statement-breakpoint
ALTER TABLE "approval_requests" ADD COLUMN IF NOT EXISTS "attachment_media_id" uuid;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "workflow_notifications" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "church_id" uuid NOT NULL,
  "recipient_user_id" uuid NOT NULL,
  "actor_user_id" uuid,
  "kind" text NOT NULL,
  "tone" text DEFAULT 'info' NOT NULL,
  "title" text NOT NULL,
  "body" text NOT NULL,
  "href" text NOT NULL,
  "subject_type" text,
  "subject_id" uuid,
  "read_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "created_by" uuid,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_by" uuid,
  "deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "workflow_notifications" ADD CONSTRAINT "workflow_notifications_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "workflow_notifications_recipient_unread_idx" ON "workflow_notifications" USING btree ("church_id","recipient_user_id","read_at","created_at");--> statement-breakpoint
ALTER TABLE "workflow_notifications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "workflow_notifications" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "workflow_notifications_tenant_isolation" ON "workflow_notifications"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);
