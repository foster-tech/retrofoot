import "dotenv/config";

import {
  assertValidSeasonDefinition,
  season2027Catalog,
  seasonRules2027,
} from "../src/domain/catalog";
import { Division } from "../src/generated/prisma/client";
import { createDatabaseClient } from "../src/infrastructure/database/client";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL must be configured to import the season catalog.");
}

const divisionMap = {
  A: Division.A,
  B: Division.B,
  C: Division.C,
  D: Division.D,
} as const;

const database = createDatabaseClient(databaseUrl);

async function importCatalog() {
  assertValidSeasonDefinition(season2027Catalog, seasonRules2027);

  await database.$transaction(async (transaction) => {
    for (const catalogClub of season2027Catalog) {
      const club = await transaction.club.upsert({
        where: { slug: catalogClub.slug },
        update: {
          name: catalogClub.name,
          shortName: catalogClub.shortName,
          stateCode: catalogClub.stateCode,
        },
        create: {
          id: catalogClub.id,
          slug: catalogClub.slug,
          name: catalogClub.name,
          shortName: catalogClub.shortName,
          stateCode: catalogClub.stateCode,
        },
      });

      await transaction.clubSeason.upsert({
        where: {
          clubId_year: {
            clubId: club.id,
            year: catalogClub.year,
          },
        },
        update: {
          division: divisionMap[catalogClub.division],
          ranking: catalogClub.ranking,
          source: catalogClub.source,
          catalogVersion: catalogClub.catalogVersion,
        },
        create: {
          clubId: club.id,
          year: catalogClub.year,
          division: divisionMap[catalogClub.division],
          ranking: catalogClub.ranking,
          source: catalogClub.source,
          catalogVersion: catalogClub.catalogVersion,
        },
      });
    }
  });

  console.info(
    `Imported ${season2027Catalog.length} fictional clubs for season ${seasonRules2027.year}.`,
  );
}

importCatalog().finally(async () => {
  await database.$disconnect();
});
