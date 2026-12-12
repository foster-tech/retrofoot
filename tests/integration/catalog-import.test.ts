import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { promisify } from "node:util";

import { CATALOG_VERSION, compactCatalogVersion, compactSeasonCatalog } from "../../src/domain/catalog";
import { createCareer } from "../../src/features/careers/service";
import { Division } from "../../src/generated/prisma/client";
import { createDatabaseClient } from "../../src/infrastructure/database/client";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL must point to the disposable integration database.");
}

const database = createDatabaseClient(databaseUrl);

after(async () => {
  await database.$disconnect();
});

test("imports the complete fictional 2027 catalog", async () => {
  const memberships = await database.clubSeason.groupBy({
    by: ["division"],
    where: { year: 2027, catalogVersion: CATALOG_VERSION },
    _count: true,
  });

  const counts = Object.fromEntries(
    memberships.map((membership) => [
      membership.division,
      membership._count,
    ]),
  );

  assert.deepEqual(counts, {
    [Division.A]: 20,
    [Division.B]: 20,
    [Division.C]: 20,
    [Division.D]: 64,
  });

  assert.equal(
    await database.clubSeason.count({
      where: {
        year: 2027,
        source: "RETROFOOT_FICTIONAL",
        catalogVersion: CATALOG_VERSION,
      },
    }),
    124,
  );
  const compact = await database.clubSeason.groupBy({
    by: ["division"], where: { year: 2027, catalogVersion: compactCatalogVersion }, _count: true,
  });
  assert.deepEqual(Object.fromEntries(compact.map(({ division, _count }) => [division, _count])), { A: 20, B: 20, C: 20, D: 20 });
});

test("imports a referenced catalog and uses its player names and positions", async () => {
  const version = "retrofoot-real-teste.1";
  const sourceUrl = "https://catalog.retrofoot.test/clubes";
  const clubs = [
    ...compactSeasonCatalog.map(({ slug, name, shortName, stateCode, division, ranking }) => ({
      slug: `ref-${slug}`, name, shortName, stateCode, division, ranking, source: "CLUBE", sourceUrl,
      roster: division === "D" && ranking === 1 ? [{ name: "Atleta de Teste", position: "FORWARD", source: "CLUBE", sourceUrl }] : [],
    })),
    ...Array.from({ length: 4 }, (_, index) => ({
      slug: `ref-reserva-${index}`, name: `Reserva Teste ${index}`, shortName: `RT${index}`, stateCode: "SP",
      division: "D", ranking: 21 + index, reserve: true, source: "CBF", sourceUrl, roster: [],
    })),
  ];
  const temporary = await mkdtemp(join(tmpdir(), "retrofoot-catalog-"));
  const email = "reference-catalog@retrofoot.test";
  try {
    const filename = join(temporary, "catalog.json");
    await writeFile(filename, JSON.stringify({ version, referenceDate: "2026-12-11", clubs }));
    await promisify(execFile)(process.execPath, ["--import", "tsx", "scripts/import-season-catalog.ts", filename]);
    const user = await database.user.create({ data: { email, name: "Catálogo de teste" } });
    const career = await createCareer(database, user.id, { tier: "FREE", name: "Carreira de teste", idempotencyKey: "reference-catalog" }, () => 0, version);
    assert.equal(career.catalogVersion, version);
    assert.equal(await database.gameClub.count({ where: { gameId: career.id } }), 80);
    assert.ok(await database.player.findFirst({
      where: { gameId: career.id, clubId: career.managedClubId ?? "", firstName: "Atleta", lastName: "de Teste", position: "FORWARD" },
    }));
  } finally {
    await database.user.deleteMany({ where: { email } });
    await database.club.deleteMany({ where: { id: { in: clubs.map(({ slug }) => `real-${slug}`) } } });
    await rm(temporary, { recursive: true, force: true });
  }
});
