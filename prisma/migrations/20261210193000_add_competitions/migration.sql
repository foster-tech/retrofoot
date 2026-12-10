ALTER TABLE "game_commands" ADD COLUMN "season_year" INTEGER;
ALTER TABLE "seasons" ADD COLUMN "calendar_start_round" INTEGER;

ALTER TABLE "competitions"
  ADD COLUMN "division" "Division",
  ADD COLUMN "outcome" JSONB;

ALTER TABLE "fixtures"
  ADD COLUMN "phase" INTEGER,
  ADD COLUMN "group_number" INTEGER,
  ADD COLUMN "tie_number" INTEGER,
  ADD COLUMN "home_discipline" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "away_discipline" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "decider" JSONB;
