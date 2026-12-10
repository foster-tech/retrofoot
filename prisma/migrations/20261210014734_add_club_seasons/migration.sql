-- CreateTable
CREATE TABLE "club_seasons" (
    "club_id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "division" "Division" NOT NULL,
    "ranking" INTEGER NOT NULL,
    "source" VARCHAR(80) NOT NULL,
    "catalog_version" VARCHAR(40) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "club_seasons_pkey" PRIMARY KEY ("club_id","year")
);

-- CreateIndex
CREATE INDEX "club_seasons_year_division_idx" ON "club_seasons"("year", "division");

-- CreateIndex
CREATE UNIQUE INDEX "club_seasons_year_division_ranking_key" ON "club_seasons"("year", "division", "ranking");

-- AddForeignKey
ALTER TABLE "club_seasons" ADD CONSTRAINT "club_seasons_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddCheckConstraint
ALTER TABLE "club_seasons" ADD CONSTRAINT "club_seasons_year_range_check" CHECK ("year" BETWEEN 2000 AND 9999);
ALTER TABLE "club_seasons" ADD CONSTRAINT "club_seasons_ranking_positive_check" CHECK ("ranking" > 0);
ALTER TABLE "club_seasons" ADD CONSTRAINT "club_seasons_source_not_blank_check" CHECK (length(trim("source")) > 0);
ALTER TABLE "club_seasons" ADD CONSTRAINT "club_seasons_catalog_version_not_blank_check" CHECK (length(trim("catalog_version")) > 0);
