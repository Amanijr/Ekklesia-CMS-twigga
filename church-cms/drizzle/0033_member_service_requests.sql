CREATE TABLE "member_service_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"church_id" uuid NOT NULL,
	"service_type" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"requester_person_id" uuid NOT NULL,
	"requester_user_id" uuid NOT NULL,
	"assignee_person_id" uuid,
	"assignee_user_id" uuid,
	"organisational_unit_id" uuid,
	"title" text,
	"body" text,
	"member_note" text,
	"preferred_timing" text,
	"visit_kind" text,
	"letter_purpose" text,
	"aid_kind" text,
	"amount_minor" integer,
	"currency" text DEFAULT 'TZS',
	"offered_slots" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"selected_slot_id" text,
	"scheduled_starts_at" timestamp with time zone,
	"scheduled_ends_at" timestamp with time zone,
	"linked_expense_id" uuid,
	"reviewer_note" text,
	"reviewed_by_user_id" uuid,
	"reviewed_at" timestamp with time zone,
	"department_decided_by_user_id" uuid,
	"department_decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_at" timestamp with time zone
);--> statement-breakpoint
ALTER TABLE "member_service_requests" ADD CONSTRAINT "member_service_requests_church_id_churches_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."churches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_service_requests" ADD CONSTRAINT "member_service_requests_requester_person_id_people_id_fk" FOREIGN KEY ("requester_person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_service_requests" ADD CONSTRAINT "member_service_requests_requester_user_id_user_accounts_id_fk" FOREIGN KEY ("requester_user_id") REFERENCES "public"."user_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_service_requests" ADD CONSTRAINT "member_service_requests_assignee_person_id_people_id_fk" FOREIGN KEY ("assignee_person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_service_requests" ADD CONSTRAINT "member_service_requests_assignee_user_id_user_accounts_id_fk" FOREIGN KEY ("assignee_user_id") REFERENCES "public"."user_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_service_requests" ADD CONSTRAINT "member_service_requests_organisational_unit_id_organisational_units_id_fk" FOREIGN KEY ("organisational_unit_id") REFERENCES "public"."organisational_units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_service_requests" ADD CONSTRAINT "member_service_requests_linked_expense_id_expenses_id_fk" FOREIGN KEY ("linked_expense_id") REFERENCES "public"."expenses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "member_service_requests_church_status_idx" ON "member_service_requests" USING btree ("church_id","status") WHERE "deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "member_service_requests_church_type_idx" ON "member_service_requests" USING btree ("church_id","service_type") WHERE "deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "member_service_requests_requester_idx" ON "member_service_requests" USING btree ("church_id","requester_person_id") WHERE "deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "member_service_requests_assignee_idx" ON "member_service_requests" USING btree ("church_id","assignee_user_id") WHERE "deleted_at" IS NULL;--> statement-breakpoint

ALTER TABLE "member_service_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "member_service_requests" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "member_service_requests_tenant_isolation" ON "member_service_requests"
  USING ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid)
  WITH CHECK ("church_id" = nullif(current_setting('app.church_id', true), '')::uuid);
