import assert from "node:assert/strict";
import { after, test } from "node:test";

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
    where: { year: 2027 },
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
        catalogVersion: "retrofoot-fictional-2027.1",
      },
    }),
    124,
  );
});
