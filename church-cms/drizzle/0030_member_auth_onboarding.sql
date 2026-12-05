-- Feature 01: self-serve PIN recovery, member invite activation, onboarding flag.

ALTER TABLE "organisation_users"
  ADD COLUMN IF NOT EXISTS "onboarding_completed_at" timestamp with time zone;

-- Existing active members skip the new first-login wizard.
UPDATE "organisation_users"
SET "onboarding_completed_at" = COALESCE("created_at", now())
WHERE "onboarding_completed_at" IS NULL
  AND "status" = 'active'
  AND "deleted_at" IS NULL;

CREATE TABLE IF NOT EXISTS "pin_recovery_tokens" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_account_id" uuid NOT NULL REFERENCES "user_accounts"("id"),
  "token_hash" text NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "used_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS "pin_recovery_tokens_token_hash_uidx"
  ON "pin_recovery_tokens" ("token_hash");

CREATE INDEX IF NOT EXISTS "pin_recovery_tokens_user_idx"
  ON "pin_recovery_tokens" ("user_account_id");

CREATE TABLE IF NOT EXISTS "member_invites" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "church_id" uuid NOT NULL REFERENCES "churches"("id"),
  "person_id" uuid NOT NULL REFERENCES "people"("id"),
  "user_account_id" uuid REFERENCES "user_accounts"("id"),
  "email" text,
  "phone_e164" text,
  "token_hash" text NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "accepted_at" timestamp with time zone,
  "invited_by_user_id" uuid NOT NULL REFERENCES "user_accounts"("id"),
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_at" timestamp with time zone
);

CREATE UNIQUE INDEX IF NOT EXISTS "member_invites_token_hash_uidx"
  ON "member_invites" ("token_hash");

CREATE INDEX IF NOT EXISTS "member_invites_church_person_idx"
  ON "member_invites" ("church_id", "person_id");

CREATE INDEX IF NOT EXISTS "member_invites_pending_idx"
  ON "member_invites" ("church_id", "expires_at")
  WHERE "accepted_at" IS NULL AND "deleted_at" IS NULL;
