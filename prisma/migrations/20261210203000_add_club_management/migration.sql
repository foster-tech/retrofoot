CREATE TYPE "LedgerKind" AS ENUM ('OPENING', 'GATE', 'PRIZE', 'PAYROLL', 'TRANSFER_IN', 'TRANSFER_OUT');
CREATE TYPE "DepartureReason" AS ENUM ('RETIRED', 'CONTRACT_ENDED');
CREATE TYPE "CoachMoveKind" AS ENUM ('STARTED', 'HIRED', 'DISMISSED');

ALTER TABLE "games" ADD COLUMN "coach_reputation" INTEGER NOT NULL DEFAULT 25
  CHECK ("coach_reputation" BETWEEN 0 AND 100);
ALTER TABLE "game_clubs" ADD COLUMN "wage_arrears_cents" BIGINT NOT NULL DEFAULT 0
  CHECK ("wage_arrears_cents" >= 0);
ALTER TABLE "players" ADD COLUMN "departure_year" INTEGER, ADD COLUMN "departure_reason" "DepartureReason";
CREATE UNIQUE INDEX "players_game_id_id_key" ON "players"("game_id", "id");

CREATE TABLE "club_ledger" (
  "id" TEXT PRIMARY KEY,
  "game_id" TEXT NOT NULL REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "club_id" TEXT NOT NULL,
  "year" INTEGER NOT NULL,
  "round" INTEGER NOT NULL,
  "kind" "LedgerKind" NOT NULL,
  "amount_cents" BIGINT NOT NULL,
  "obligation_cents" BIGINT,
  "source_key" VARCHAR(120) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("game_id", "club_id") REFERENCES "game_clubs"("game_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "club_ledger_game_id_club_id_source_key_key" ON "club_ledger"("game_id", "club_id", "source_key");
CREATE INDEX "club_ledger_game_id_club_id_year_round_idx" ON "club_ledger"("game_id", "club_id", "year", "round");

CREATE TABLE "transfer_deals" (
  "id" TEXT PRIMARY KEY,
  "game_id" TEXT NOT NULL REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "player_id" TEXT NOT NULL,
  "seller_id" TEXT NOT NULL,
  "buyer_id" TEXT NOT NULL,
  "request_key" VARCHAR(120) NOT NULL,
  "year" INTEGER NOT NULL,
  "round" INTEGER NOT NULL,
  "accepted" BOOLEAN NOT NULL,
  "fee_cents" BIGINT NOT NULL CHECK ("fee_cents" >= 0),
  "salary_cents" BIGINT NOT NULL CHECK ("salary_cents" > 0),
  "years" INTEGER NOT NULL CHECK ("years" BETWEEN 1 AND 5),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ("buyer_id" <> "seller_id"),
  FOREIGN KEY ("game_id", "player_id") REFERENCES "players"("game_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("game_id", "seller_id") REFERENCES "game_clubs"("game_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("game_id", "buyer_id") REFERENCES "game_clubs"("game_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "transfer_deals_game_id_request_key_key" ON "transfer_deals"("game_id", "request_key");
CREATE INDEX "transfer_deals_game_id_year_round_idx" ON "transfer_deals"("game_id", "year", "round");

CREATE TABLE "coach_offers" (
  "id" TEXT PRIMARY KEY,
  "game_id" TEXT NOT NULL REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "club_id" TEXT NOT NULL,
  "year" INTEGER NOT NULL,
  "required_reputation" INTEGER NOT NULL,
  "accepted_at" TIMESTAMPTZ(3),
  FOREIGN KEY ("game_id", "club_id") REFERENCES "game_clubs"("game_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "coach_offers_game_id_year_club_id_key" ON "coach_offers"("game_id", "year", "club_id");

CREATE TABLE "coach_moves" (
  "id" TEXT PRIMARY KEY,
  "game_id" TEXT NOT NULL REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "club_id" TEXT NOT NULL,
  "year" INTEGER NOT NULL,
  "round" INTEGER NOT NULL,
  "kind" "CoachMoveKind" NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("game_id", "club_id") REFERENCES "game_clubs"("game_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "coach_moves_game_id_year_round_idx" ON "coach_moves"("game_id", "year", "round");
