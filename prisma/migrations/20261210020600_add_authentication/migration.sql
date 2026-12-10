ALTER TABLE "users"
  ADD COLUMN "email_verified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "image" VARCHAR(2048);

CREATE TABLE "sessions" (
  "id" TEXT NOT NULL,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "token" VARCHAR(255) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "ip_address" VARCHAR(64),
  "user_agent" TEXT,
  "user_id" TEXT NOT NULL,
  CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "accounts" (
  "id" TEXT NOT NULL,
  "account_id" VARCHAR(255) NOT NULL,
  "provider_id" VARCHAR(120) NOT NULL,
  "user_id" TEXT NOT NULL,
  "access_token" TEXT,
  "refresh_token" TEXT,
  "id_token" TEXT,
  "access_token_expires_at" TIMESTAMPTZ(3),
  "refresh_token_expires_at" TIMESTAMPTZ(3),
  "scope" TEXT,
  "password" TEXT,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "verifications" (
  "id" TEXT NOT NULL,
  "identifier" VARCHAR(255) NOT NULL,
  "value" TEXT NOT NULL,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "created_at" TIMESTAMPTZ(3) DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3),
  CONSTRAINT "verifications_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "sessions_token_key" ON "sessions"("token");
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");
CREATE UNIQUE INDEX "accounts_provider_id_account_id_key" ON "accounts"("provider_id", "account_id");
CREATE INDEX "accounts_user_id_idx" ON "accounts"("user_id");
CREATE INDEX "verifications_identifier_idx" ON "verifications"("identifier");

ALTER TABLE "sessions"
  ADD CONSTRAINT "sessions_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "accounts"
  ADD CONSTRAINT "accounts_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TYPE "Entitlement" AS ENUM ('FREE', 'PREMIUM');
CREATE TYPE "SubscriptionStatus" AS ENUM ('NONE', 'ACTIVE', 'PAST_DUE', 'CANCELED');
CREATE TYPE "CareerTier" AS ENUM ('FREE', 'PREMIUM');

ALTER TABLE "users"
  ADD COLUMN "entitlement" "Entitlement" NOT NULL DEFAULT 'FREE',
  ADD COLUMN "subscription_status" "SubscriptionStatus" NOT NULL DEFAULT 'NONE',
  ADD COLUMN "stripe_customer_id" VARCHAR(255);

ALTER TABLE "games"
  ADD COLUMN "tier" "CareerTier" NOT NULL DEFAULT 'FREE',
  ADD COLUMN "managed_club_id" TEXT,
  ADD COLUMN "creation_key" VARCHAR(120),
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX "users_stripe_customer_id_key" ON "users"("stripe_customer_id");
CREATE UNIQUE INDEX "games_user_id_creation_key_key" ON "games"("user_id", "creation_key");

CREATE TABLE "game_commands" (
  "id" TEXT NOT NULL,
  "game_id" TEXT NOT NULL,
  "idempotency_key" VARCHAR(120) NOT NULL,
  "resulting_round" INTEGER NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "game_commands_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "billing_events" (
  "id" TEXT NOT NULL,
  "provider_event_id" VARCHAR(255) NOT NULL,
  "type" VARCHAR(120) NOT NULL,
  "processed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "billing_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "game_commands_game_id_idempotency_key_key"
  ON "game_commands"("game_id", "idempotency_key");
CREATE UNIQUE INDEX "billing_events_provider_event_id_key"
  ON "billing_events"("provider_event_id");

ALTER TABLE "game_commands"
  ADD CONSTRAINT "game_commands_game_id_fkey"
  FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;
