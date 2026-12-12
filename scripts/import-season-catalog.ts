import "dotenv/config";

import { readFile } from "node:fs/promises";

import {
  assertValidSeasonDefinition,
  compactSeasonCatalog,
  compactSeasonRules,
  season2027Catalog,
  seasonRules2027,
  type CatalogClub,
} from "../src/domain/catalog";
import { readReferenceCatalog } from "../src/domain/catalog/reference";
import { Prisma } from "../src/generated/prisma/client";
import { createDatabaseClient } from "../src/infrastructure/database/client";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL must be configured to import the season catalog.");
}

const database = createDatabaseClient(databaseUrl);

async function importCatalog(clubs: readonly CatalogClub[]) {
  await database.$transaction(async (transaction) => {
    for (const catalogClub of clubs) {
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

      const key = { clubId: club.id, year: catalogClub.year, catalogVersion: catalogClub.catalogVersion };
      const data = {
        division: catalogClub.division, ranking: catalogClub.ranking, reserve: catalogClub.reserve ?? false,
        source: catalogClub.source, sourceUrl: catalogClub.sourceUrl ?? null,
        roster: catalogClub.roster?.map((entry) => ({ ...entry })) ?? Prisma.DbNull,
      };
      await transaction.clubSeason.upsert({
        where: { clubId_year_catalogVersion: key },
        update: data,
        create: { ...key, ...data },
      });
    }
  }, { timeout: 30_000 });
  console.info(`Imported ${clubs.length} clubs for catalog ${clubs[0].catalogVersion}.`);
}

async function main() {
  const [catalogFile] = process.argv.slice(2);
  if (catalogFile) {
    const reference = readReferenceCatalog(JSON.parse(await readFile(catalogFile, "utf8")));
    await importCatalog(reference.clubs);
    return;
  }
  assertValidSeasonDefinition(season2027Catalog, seasonRules2027);
  assertValidSeasonDefinition(compactSeasonCatalog, compactSeasonRules);
  await importCatalog(season2027Catalog);
  await importCatalog(compactSeasonCatalog);
}

main().finally(async () => {
  await database.$disconnect();
});
