CREATE TYPE "PlayerStatus" AS ENUM ('AVAILABLE', 'INJURED', 'SUSPENDED');
CREATE TYPE "TacticalStyle" AS ENUM ('BALANCED', 'ATTACKING', 'DEFENSIVE', 'COUNTER_ATTACK');
CREATE TYPE "TrainingFocus" AS ENUM ('BALANCED', 'FITNESS', 'MORALE');

ALTER TABLE "game_clubs"
  ADD COLUMN "training_focus" "TrainingFocus" NOT NULL DEFAULT 'BALANCED';

ALTER TABLE "players"
  ADD COLUMN "status" "PlayerStatus" NOT NULL DEFAULT 'AVAILABLE',
  ADD COLUMN "injury_rounds" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "suspension_rounds" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "tactics" (
  "id" TEXT NOT NULL,
  "game_id" TEXT NOT NULL,
  "formation" VARCHAR(20) NOT NULL,
  "style" "TacticalStyle" NOT NULL DEFAULT 'BALANCED',
  "starters" TEXT[] NOT NULL,
  "reserves" TEXT[] NOT NULL,
  "pressing" INTEGER NOT NULL DEFAULT 50,
  "tempo" INTEGER NOT NULL DEFAULT 50,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "tactics_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tactics_pressing_check" CHECK ("pressing" BETWEEN 0 AND 100),
  CONSTRAINT "tactics_tempo_check" CHECK ("tempo" BETWEEN 0 AND 100)
);

CREATE UNIQUE INDEX "tactics_game_id_key" ON "tactics"("game_id");

ALTER TABLE "tactics"
  ADD CONSTRAINT "tactics_game_id_fkey"
  FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "players"
  ADD CONSTRAINT "players_recovery_rounds_check"
  CHECK ("injury_rounds" >= 0 AND "suspension_rounds" >= 0);
