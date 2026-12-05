-- Phase 6 — basic bank / cash / momo reconciliation (FIN-CASH-02).

CREATE TABLE "account_reconciliations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"financial_account_id" uuid NOT NULL,
	"statement_date" date NOT NULL,
	"statement_balance_minor" integer NOT NULL,
	"beginning_balance_minor" integer DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'TZS' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"note" text,
	"completed_at" timestamp with time zone,
	"completed_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "account_reconciliations" ADD CONSTRAINT "account_reconciliations_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_reconciliations" ADD CONSTRAINT "account_reconciliations_financial_account_id_financial_accounts_id_fk" FOREIGN KEY ("financial_account_id") REFERENCES "public"."financial_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_reconciliations_church_fa_idx" ON "account_reconciliations" USING btree ("church_id","financial_account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "account_reconciliations_one_open_uidx" ON "account_reconciliations" USING btree ("church_id","financial_account_id") WHERE "status" = 'open' AND "deleted_at" IS NULL;--> statement-breakpoint

CREATE TABLE "account_reconciliation_clears" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"reconciliation_id" uuid NOT NULL,
	"journal_line_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid
);--> statement-breakpoint
ALTER TABLE "account_reconciliation_clears" ADD CONSTRAINT "account_reconciliation_clears_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_reconciliation_clears" ADD CONSTRAINT "account_reconciliation_clears_reconciliation_id_account_reconciliations_id_fk" FOREIGN KEY ("reconciliation_id") REFERENCES "public"."account_reconciliations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_reconciliation_clears" ADD CONSTRAINT "account_reconciliation_clears_journal_line_id_journal_lines_id_fk" FOREIGN KEY ("journal_line_id") REFERENCES "public"."journal_lines"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "account_reconciliation_clears_line_uidx" ON "account_reconciliation_clears" USING btree ("journal_line_id");--> statement-breakpoint
CREATE INDEX "account_reconciliation_clears_recon_idx" ON "account_reconciliation_clears" USING btree ("reconciliation_id");--> statement-breakpoint

ALTER TABLE "account_reconciliations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "account_reconciliations" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "account_reconciliations_tenant_isolation" ON "account_reconciliations"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);--> statement-breakpoint

ALTER TABLE "account_reconciliation_clears" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "account_reconciliation_clears" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "account_reconciliation_clears_tenant_isolation" ON "account_reconciliation_clears"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);
