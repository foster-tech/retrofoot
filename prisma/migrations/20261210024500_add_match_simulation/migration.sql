ALTER TABLE "fixtures"
  ADD COLUMN "simulation_version" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "events" JSONB,
  ADD COLUMN "statistics" JSONB;

ALTER TABLE "game_commands"
  ADD COLUMN "fixture_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
