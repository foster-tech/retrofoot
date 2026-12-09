-- CreateEnum
CREATE TYPE "GameStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "Division" AS ENUM ('A', 'B', 'C', 'D');

-- CreateEnum
CREATE TYPE "PlayerPosition" AS ENUM ('GOALKEEPER', 'RIGHT_BACK', 'LEFT_BACK', 'CENTER_BACK', 'DEFENSIVE_MIDFIELDER', 'MIDFIELDER', 'ATTACKING_MIDFIELDER', 'WINGER', 'FORWARD');

-- CreateEnum
CREATE TYPE "SeasonStatus" AS ENUM ('PLANNED', 'ACTIVE', 'FINISHED');

-- CreateEnum
CREATE TYPE "CompetitionType" AS ENUM ('LEAGUE', 'CUP');

-- CreateEnum
CREATE TYPE "FixtureStatus" AS ENUM ('SCHEDULED', 'PLAYED', 'POSTPONED', 'CANCELLED');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" VARCHAR(320) NOT NULL,
    "display_name" VARCHAR(120) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "games" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "status" "GameStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "games_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clubs" (
    "id" TEXT NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "short_name" VARCHAR(40) NOT NULL,
    "state_code" CHAR(2),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "clubs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "game_clubs" (
    "id" TEXT NOT NULL,
    "game_id" TEXT NOT NULL,
    "club_id" TEXT NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "short_name" VARCHAR(40) NOT NULL,
    "current_division" "Division" NOT NULL,
    "budget_cents" BIGINT NOT NULL DEFAULT 0,
    "reputation" INTEGER NOT NULL DEFAULT 50,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "game_clubs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "players" (
    "id" TEXT NOT NULL,
    "game_id" TEXT NOT NULL,
    "club_id" TEXT NOT NULL,
    "first_name" VARCHAR(80) NOT NULL,
    "last_name" VARCHAR(120) NOT NULL,
    "birth_date" DATE NOT NULL,
    "position" "PlayerPosition" NOT NULL,
    "shirt_number" INTEGER,
    "overall" INTEGER NOT NULL,
    "potential" INTEGER NOT NULL,
    "fitness" INTEGER NOT NULL DEFAULT 100,
    "morale" INTEGER NOT NULL DEFAULT 50,
    "salary_cents" BIGINT NOT NULL DEFAULT 0,
    "contract_ends_year" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "players_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seasons" (
    "id" TEXT NOT NULL,
    "game_id" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "status" "SeasonStatus" NOT NULL DEFAULT 'PLANNED',
    "current_round" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "seasons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competitions" (
    "id" TEXT NOT NULL,
    "game_id" TEXT NOT NULL,
    "season_id" TEXT NOT NULL,
    "type" "CompetitionType" NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "rules_version" VARCHAR(40) NOT NULL,
    "rules" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "competitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competition_clubs" (
    "game_id" TEXT NOT NULL,
    "competition_id" TEXT NOT NULL,
    "club_id" TEXT NOT NULL,
    "seed" INTEGER,

    CONSTRAINT "competition_clubs_pkey" PRIMARY KEY ("competition_id","club_id")
);

-- CreateTable
CREATE TABLE "fixtures" (
    "id" TEXT NOT NULL,
    "game_id" TEXT NOT NULL,
    "competition_id" TEXT NOT NULL,
    "home_club_id" TEXT NOT NULL,
    "away_club_id" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "kickoff_at" TIMESTAMPTZ(3),
    "status" "FixtureStatus" NOT NULL DEFAULT 'SCHEDULED',
    "home_score" INTEGER,
    "away_score" INTEGER,
    "simulation_seed" VARCHAR(120),
    "played_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "fixtures_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "games_user_id_updated_at_idx" ON "games"("user_id", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "clubs_slug_key" ON "clubs"("slug");

-- CreateIndex
CREATE INDEX "game_clubs_game_id_current_division_idx" ON "game_clubs"("game_id", "current_division");

-- CreateIndex
CREATE UNIQUE INDEX "game_clubs_game_id_id_key" ON "game_clubs"("game_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "game_clubs_game_id_club_id_key" ON "game_clubs"("game_id", "club_id");

-- CreateIndex
CREATE INDEX "players_game_id_club_id_position_idx" ON "players"("game_id", "club_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "players_game_id_club_id_shirt_number_key" ON "players"("game_id", "club_id", "shirt_number");

-- CreateIndex
CREATE UNIQUE INDEX "seasons_game_id_id_key" ON "seasons"("game_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "seasons_game_id_sequence_key" ON "seasons"("game_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "seasons_game_id_year_key" ON "seasons"("game_id", "year");

-- CreateIndex
CREATE INDEX "competitions_game_id_season_id_idx" ON "competitions"("game_id", "season_id");

-- CreateIndex
CREATE UNIQUE INDEX "competitions_game_id_id_key" ON "competitions"("game_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "competitions_season_id_type_name_key" ON "competitions"("season_id", "type", "name");

-- CreateIndex
CREATE INDEX "competition_clubs_game_id_club_id_idx" ON "competition_clubs"("game_id", "club_id");

-- CreateIndex
CREATE INDEX "fixtures_game_id_status_kickoff_at_idx" ON "fixtures"("game_id", "status", "kickoff_at");

-- CreateIndex
CREATE INDEX "fixtures_competition_id_round_idx" ON "fixtures"("competition_id", "round");

-- CreateIndex
CREATE UNIQUE INDEX "fixtures_competition_id_round_home_club_id_away_club_id_key" ON "fixtures"("competition_id", "round", "home_club_id", "away_club_id");

-- AddForeignKey
ALTER TABLE "games" ADD CONSTRAINT "games_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_clubs" ADD CONSTRAINT "game_clubs_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_clubs" ADD CONSTRAINT "game_clubs_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "players" ADD CONSTRAINT "players_game_id_club_id_fkey" FOREIGN KEY ("game_id", "club_id") REFERENCES "game_clubs"("game_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_game_id_season_id_fkey" FOREIGN KEY ("game_id", "season_id") REFERENCES "seasons"("game_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_clubs" ADD CONSTRAINT "competition_clubs_game_id_competition_id_fkey" FOREIGN KEY ("game_id", "competition_id") REFERENCES "competitions"("game_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_clubs" ADD CONSTRAINT "competition_clubs_game_id_club_id_fkey" FOREIGN KEY ("game_id", "club_id") REFERENCES "game_clubs"("game_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixtures" ADD CONSTRAINT "fixtures_game_id_competition_id_fkey" FOREIGN KEY ("game_id", "competition_id") REFERENCES "competitions"("game_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixtures" ADD CONSTRAINT "fixtures_game_id_home_club_id_fkey" FOREIGN KEY ("game_id", "home_club_id") REFERENCES "game_clubs"("game_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixtures" ADD CONSTRAINT "fixtures_game_id_away_club_id_fkey" FOREIGN KEY ("game_id", "away_club_id") REFERENCES "game_clubs"("game_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddCheckConstraint
ALTER TABLE "game_clubs" ADD CONSTRAINT "game_clubs_budget_nonnegative_check" CHECK ("budget_cents" >= 0);
ALTER TABLE "game_clubs" ADD CONSTRAINT "game_clubs_reputation_range_check" CHECK ("reputation" BETWEEN 0 AND 100);

ALTER TABLE "players" ADD CONSTRAINT "players_shirt_number_range_check" CHECK ("shirt_number" IS NULL OR "shirt_number" BETWEEN 1 AND 99);
ALTER TABLE "players" ADD CONSTRAINT "players_overall_range_check" CHECK ("overall" BETWEEN 0 AND 100);
ALTER TABLE "players" ADD CONSTRAINT "players_potential_range_check" CHECK ("potential" BETWEEN 0 AND 100);
ALTER TABLE "players" ADD CONSTRAINT "players_fitness_range_check" CHECK ("fitness" BETWEEN 0 AND 100);
ALTER TABLE "players" ADD CONSTRAINT "players_morale_range_check" CHECK ("morale" BETWEEN 0 AND 100);
ALTER TABLE "players" ADD CONSTRAINT "players_salary_nonnegative_check" CHECK ("salary_cents" >= 0);

ALTER TABLE "seasons" ADD CONSTRAINT "seasons_sequence_positive_check" CHECK ("sequence" > 0);
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_year_range_check" CHECK ("year" BETWEEN 2000 AND 9999);
ALTER TABLE "seasons" ADD CONSTRAINT "seasons_current_round_nonnegative_check" CHECK ("current_round" >= 0);

ALTER TABLE "competition_clubs" ADD CONSTRAINT "competition_clubs_seed_positive_check" CHECK ("seed" IS NULL OR "seed" > 0);

ALTER TABLE "fixtures" ADD CONSTRAINT "fixtures_round_positive_check" CHECK ("round" > 0);
ALTER TABLE "fixtures" ADD CONSTRAINT "fixtures_distinct_clubs_check" CHECK ("home_club_id" <> "away_club_id");
ALTER TABLE "fixtures" ADD CONSTRAINT "fixtures_score_state_check" CHECK (
    (
        "status" = 'PLAYED'
        AND "home_score" IS NOT NULL
        AND "away_score" IS NOT NULL
        AND "home_score" >= 0
        AND "away_score" >= 0
        AND "played_at" IS NOT NULL
    )
    OR
    (
        "status" <> 'PLAYED'
        AND "home_score" IS NULL
        AND "away_score" IS NULL
        AND "played_at" IS NULL
    )
);
