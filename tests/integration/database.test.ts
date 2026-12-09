import assert from "node:assert/strict";
import { after, test } from "node:test";

import {
  FixtureStatus,
  PlayerPosition,
} from "../../src/generated/prisma/client";
import { createDatabaseClient } from "../../src/infrastructure/database/client";
import {
  findGameForUser,
  listGamesForUser,
} from "../../src/infrastructure/database/game-repository";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL must point to the disposable integration database.");
}

const database = createDatabaseClient(databaseUrl);

after(async () => {
  await database.$disconnect();
});

test("lists only saves owned by the requested user", async () => {
  const games = await listGamesForUser(database, "seed-user-alice");

  assert.deepEqual(
    games.map((game) => game.id),
    ["seed-game-alice"],
  );

  const crossUserGame = await findGameForUser(
    database,
    "seed-user-alice",
    "seed-game-bruno",
  );

  assert.equal(crossUserGame, null);
});

test("rejects a player linked to a club from another save", async () => {
  await assert.rejects(
    database.player.create({
      data: {
        id: "invalid-cross-save-player",
        gameId: "seed-game-alice",
        clubId: "seed-game-club-litoral-bruno",
        firstName: "Cross",
        lastName: "Save",
        birthDate: new Date("2000-01-01T00:00:00.000Z"),
        position: PlayerPosition.FORWARD,
        overall: 50,
        potential: 50,
        fitness: 100,
        morale: 50,
        salaryCents: 0n,
        contractEndsYear: 2028,
      },
    }),
  );
});

test("rejects fixtures where home and away clubs are equal", async () => {
  await assert.rejects(
    database.fixture.create({
      data: {
        id: "invalid-same-club-fixture",
        gameId: "seed-game-alice",
        competitionId: "seed-competition-alice-serie-d",
        homeClubId: "seed-game-club-aurora-alice",
        awayClubId: "seed-game-club-aurora-alice",
        round: 2,
        status: FixtureStatus.SCHEDULED,
      },
    }),
  );
});

test("cascades user deletion to owned saves", async () => {
  await database.user.create({
    data: {
      id: "temporary-user-for-cascade",
      email: "cascade@retrofoot.test",
      displayName: "Cascade Test",
      games: {
        create: {
          id: "temporary-game-for-cascade",
          name: "Temporary Career",
        },
      },
    },
  });

  await database.user.delete({
    where: { id: "temporary-user-for-cascade" },
  });

  const deletedGame = await database.game.findUnique({
    where: { id: "temporary-game-for-cascade" },
  });

  assert.equal(deletedGame, null);
});
