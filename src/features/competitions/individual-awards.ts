import { individualRankings } from "@/domain/competitions/individual-awards";
import type { Prisma } from "@/generated/prisma/client";

export const individualAwardPrizeCents = 50_000_000n;

type AwardsDatabase = Pick<Prisma.TransactionClient, "fixture" | "player">;

export async function readIndividualAwards(database: AwardsDatabase, gameId: string, competitionId: string) {
  const [fixtures, goalkeepers] = await Promise.all([
    database.fixture.findMany({
      where: { competitionId, status: "PLAYED" },
      select: {
        homeClubId: true, awayClubId: true, homeScore: true, awayScore: true,
        status: true, events: true, statistics: true,
      },
    }),
    database.player.findMany({
      where: { gameId, position: "GOALKEEPER" },
      select: { id: true, firstName: true, lastName: true, clubId: true, overall: true },
    }),
  ]);
  return individualRankings(fixtures, goalkeepers.map((player) => ({
    id: player.id, name: `${player.firstName} ${player.lastName}`, clubId: player.clubId, overall: player.overall,
  })));
}
