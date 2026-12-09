import "dotenv/config";

import { createDatabaseClient } from "../src/infrastructure/database/client";
import {
  CompetitionType,
  Division,
  FixtureStatus,
  type PrismaClient,
  PlayerPosition,
  SeasonStatus,
} from "../src/generated/prisma/client";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL must be configured to seed the database.");
}

const database = createDatabaseClient(databaseUrl);

async function seedDatabase(prisma: PrismaClient) {
  await prisma.$transaction(async (transaction) => {
    await transaction.user.upsert({
      where: { email: "alice@retrofoot.test" },
      update: { displayName: "Alice Treinadora" },
      create: {
        id: "seed-user-alice",
        email: "alice@retrofoot.test",
        displayName: "Alice Treinadora",
      },
    });

    await transaction.user.upsert({
      where: { email: "bruno@retrofoot.test" },
      update: { displayName: "Bruno Treinador" },
      create: {
        id: "seed-user-bruno",
        email: "bruno@retrofoot.test",
        displayName: "Bruno Treinador",
      },
    });

    const clubs = [
      {
        id: "seed-club-aurora",
        slug: "atletico-aurora",
        name: "Atlético Aurora",
        shortName: "Aurora",
        stateCode: "SP",
      },
      {
        id: "seed-club-serra",
        slug: "uniao-da-serra",
        name: "União da Serra",
        shortName: "Serra",
        stateCode: "MG",
      },
      {
        id: "seed-club-litoral",
        slug: "estrela-do-litoral",
        name: "Estrela do Litoral",
        shortName: "Estrela",
        stateCode: "SC",
      },
    ] as const;

    for (const club of clubs) {
      await transaction.club.upsert({
        where: { slug: club.slug },
        update: club,
        create: club,
      });
    }

    await transaction.game.upsert({
      where: { id: "seed-game-alice" },
      update: {
        userId: "seed-user-alice",
        name: "Carreira da Alice",
      },
      create: {
        id: "seed-game-alice",
        userId: "seed-user-alice",
        name: "Carreira da Alice",
      },
    });

    await transaction.game.upsert({
      where: { id: "seed-game-bruno" },
      update: {
        userId: "seed-user-bruno",
        name: "Carreira do Bruno",
      },
      create: {
        id: "seed-game-bruno",
        userId: "seed-user-bruno",
        name: "Carreira do Bruno",
      },
    });

    const careerClubs = [
      {
        id: "seed-game-club-aurora-alice",
        gameId: "seed-game-alice",
        clubId: "seed-club-aurora",
        name: "Atlético Aurora",
        shortName: "Aurora",
        currentDivision: Division.D,
        budgetCents: 500_000_000n,
        reputation: 35,
      },
      {
        id: "seed-game-club-serra-alice",
        gameId: "seed-game-alice",
        clubId: "seed-club-serra",
        name: "União da Serra",
        shortName: "Serra",
        currentDivision: Division.D,
        budgetCents: 450_000_000n,
        reputation: 32,
      },
      {
        id: "seed-game-club-litoral-bruno",
        gameId: "seed-game-bruno",
        clubId: "seed-club-litoral",
        name: "Estrela do Litoral",
        shortName: "Estrela",
        currentDivision: Division.D,
        budgetCents: 480_000_000n,
        reputation: 34,
      },
    ] as const;

    for (const careerClub of careerClubs) {
      await transaction.gameClub.upsert({
        where: { id: careerClub.id },
        update: careerClub,
        create: careerClub,
      });
    }

    const players = [
      {
        id: "seed-player-alice-goalkeeper",
        gameId: "seed-game-alice",
        clubId: "seed-game-club-aurora-alice",
        firstName: "Caio",
        lastName: "Mendes",
        birthDate: new Date("2000-04-12T00:00:00.000Z"),
        position: PlayerPosition.GOALKEEPER,
        shirtNumber: 1,
        overall: 61,
        potential: 68,
        fitness: 100,
        morale: 60,
        salaryCents: 3_500_000n,
        contractEndsYear: 2028,
      },
      {
        id: "seed-player-alice-forward",
        gameId: "seed-game-alice",
        clubId: "seed-game-club-aurora-alice",
        firstName: "Ravi",
        lastName: "Costa",
        birthDate: new Date("2002-09-03T00:00:00.000Z"),
        position: PlayerPosition.FORWARD,
        shirtNumber: 9,
        overall: 64,
        potential: 74,
        fitness: 96,
        morale: 62,
        salaryCents: 4_200_000n,
        contractEndsYear: 2029,
      },
      {
        id: "seed-player-bruno-midfielder",
        gameId: "seed-game-bruno",
        clubId: "seed-game-club-litoral-bruno",
        firstName: "Davi",
        lastName: "Rocha",
        birthDate: new Date("2001-02-18T00:00:00.000Z"),
        position: PlayerPosition.MIDFIELDER,
        shirtNumber: 8,
        overall: 62,
        potential: 70,
        fitness: 98,
        morale: 58,
        salaryCents: 3_700_000n,
        contractEndsYear: 2028,
      },
    ] as const;

    for (const player of players) {
      await transaction.player.upsert({
        where: { id: player.id },
        update: player,
        create: player,
      });
    }

    await transaction.season.upsert({
      where: { id: "seed-season-alice-2027" },
      update: {
        status: SeasonStatus.ACTIVE,
        currentRound: 0,
      },
      create: {
        id: "seed-season-alice-2027",
        gameId: "seed-game-alice",
        sequence: 1,
        year: 2027,
        status: SeasonStatus.ACTIVE,
      },
    });

    await transaction.competition.upsert({
      where: { id: "seed-competition-alice-serie-d" },
      update: {
        rulesVersion: "test-v1",
        rules: { format: "test-round-robin", pointsForWin: 3 },
      },
      create: {
        id: "seed-competition-alice-serie-d",
        gameId: "seed-game-alice",
        seasonId: "seed-season-alice-2027",
        type: CompetitionType.LEAGUE,
        name: "Liga de Teste D",
        rulesVersion: "test-v1",
        rules: { format: "test-round-robin", pointsForWin: 3 },
      },
    });

    for (const [index, clubId] of [
      "seed-game-club-aurora-alice",
      "seed-game-club-serra-alice",
    ].entries()) {
      await transaction.competitionClub.upsert({
        where: {
          competitionId_clubId: {
            competitionId: "seed-competition-alice-serie-d",
            clubId,
          },
        },
        update: { seed: index + 1 },
        create: {
          gameId: "seed-game-alice",
          competitionId: "seed-competition-alice-serie-d",
          clubId,
          seed: index + 1,
        },
      });
    }

    await transaction.fixture.upsert({
      where: { id: "seed-fixture-alice-round-1" },
      update: {
        status: FixtureStatus.SCHEDULED,
        kickoffAt: new Date("2027-04-10T19:00:00.000Z"),
      },
      create: {
        id: "seed-fixture-alice-round-1",
        gameId: "seed-game-alice",
        competitionId: "seed-competition-alice-serie-d",
        homeClubId: "seed-game-club-aurora-alice",
        awayClubId: "seed-game-club-serra-alice",
        round: 1,
        kickoffAt: new Date("2027-04-10T19:00:00.000Z"),
        status: FixtureStatus.SCHEDULED,
      },
    });
  });
}

seedDatabase(database)
  .then(() => {
    console.info("Test database seeded successfully.");
  })
  .finally(async () => {
    await database.$disconnect();
  });
