ALTER TABLE "games"
    ADD COLUMN "catalog_version" VARCHAR(40) NOT NULL DEFAULT 'retrofoot-fictional-2027.1';

ALTER TABLE "club_seasons"
    ADD COLUMN "source_url" TEXT,
    ADD COLUMN "reserve" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "roster" JSONB,
    DROP CONSTRAINT "club_seasons_pkey",
    ADD CONSTRAINT "club_seasons_pkey" PRIMARY KEY ("club_id", "year", "catalog_version");

DROP INDEX "club_seasons_year_division_ranking_key";
DROP INDEX "club_seasons_year_division_idx";
CREATE UNIQUE INDEX "club_seasons_catalog_version_year_division_ranking_key"
    ON "club_seasons"("catalog_version", "year", "division", "ranking");
