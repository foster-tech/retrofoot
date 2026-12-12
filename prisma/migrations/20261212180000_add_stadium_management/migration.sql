ALTER TYPE "LedgerKind" ADD VALUE 'STADIUM';

ALTER TABLE "game_clubs"
  ADD COLUMN "stadium_capacity" INTEGER NOT NULL DEFAULT 10000;

UPDATE "game_clubs"
SET "stadium_capacity" = CASE "current_division"
  WHEN 'A' THEN 40000
  WHEN 'B' THEN 28000
  WHEN 'C' THEN 18000
  ELSE 10000
END;

ALTER TABLE "game_clubs"
  ADD CONSTRAINT "game_clubs_stadium_capacity_check"
  CHECK ("stadium_capacity" BETWEEN 1000 AND 100000);

ALTER TABLE "fixtures"
  ADD COLUMN "attendance" INTEGER,
  ADD COLUMN "gate_revenue_cents" BIGINT;

ALTER TABLE "fixtures"
  ADD CONSTRAINT "fixtures_attendance_nonnegative_check"
  CHECK ("attendance" IS NULL OR "attendance" >= 0),
  ADD CONSTRAINT "fixtures_gate_revenue_nonnegative_check"
  CHECK ("gate_revenue_cents" IS NULL OR "gate_revenue_cents" >= 0);
