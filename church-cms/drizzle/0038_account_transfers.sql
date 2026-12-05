-- Phase 5 — financial account transfers (cashbook).

CREATE TABLE "account_transfers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"from_financial_account_id" uuid NOT NULL,
	"to_financial_account_id" uuid NOT NULL,
	"amount_minor" integer NOT NULL,
	"currency" text DEFAULT 'TZS' NOT NULL,
	"transfer_date" date NOT NULL,
	"memo" text,
	"reference" text,
	"journal_id" uuid,
	"status" text DEFAULT 'posted' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "account_transfers" ADD CONSTRAINT "account_transfers_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_transfers" ADD CONSTRAINT "account_transfers_from_financial_account_id_financial_accounts_id_fk" FOREIGN KEY ("from_financial_account_id") REFERENCES "public"."financial_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_transfers" ADD CONSTRAINT "account_transfers_to_financial_account_id_financial_accounts_id_fk" FOREIGN KEY ("to_financial_account_id") REFERENCES "public"."financial_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_transfers" ADD CONSTRAINT "account_transfers_journal_id_journals_id_fk" FOREIGN KEY ("journal_id") REFERENCES "public"."journals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_transfers_church_date_idx" ON "account_transfers" USING btree ("church_id","transfer_date");--> statement-breakpoint

ALTER TABLE "account_transfers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "account_transfers" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "account_transfers_tenant_isolation" ON "account_transfers"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);
