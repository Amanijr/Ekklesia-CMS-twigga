-- Phase B3 — staff preview links for pastoral content (24h, SHA-256 hashed tokens).

CREATE TABLE "pastoral_preview_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"content_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_by" uuid,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "pastoral_preview_tokens" ADD CONSTRAINT "pastoral_preview_tokens_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pastoral_preview_tokens" ADD CONSTRAINT "pastoral_preview_tokens_content_id_pastoral_contents_id_fk" FOREIGN KEY ("content_id") REFERENCES "public"."pastoral_contents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pastoral_preview_tokens_hash_uidx" ON "pastoral_preview_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "pastoral_preview_tokens_content_idx" ON "pastoral_preview_tokens" USING btree ("church_id", "content_id");--> statement-breakpoint
ALTER TABLE "pastoral_preview_tokens" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pastoral_preview_tokens" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "pastoral_preview_tokens_tenant_isolation" ON "pastoral_preview_tokens"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);
