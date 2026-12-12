import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { lockCareer } from "@/infrastructure/database/game-repository";

export class ManagementError extends Error {
  constructor(readonly code: "unavailable" | "window" | "budget" | "squad" | "invalid" | "stale" | "stadiumBudget" | "stadiumLimit") {
    super(code);
  }
}

export async function lockManagement(database: Prisma.TransactionClient, userId: string, gameId: string) {
  const game = await lockCareer(database, userId, gameId);
  if (!game?.managedClubId || game.status !== "ACTIVE") throw new ManagementError("unavailable");
  const season = await database.season.findFirst({ where: { gameId, status: "ACTIVE" }, orderBy: { sequence: "desc" } });
  if (!season) throw new ManagementError("unavailable");
  return { game: { ...game, managedClubId: game.managedClubId }, season };
}

export async function participatingClubIds(database: Pick<PrismaClient, "competitionClub" | "gameClub">, gameId: string, seasonId: string) {
  const entries = await database.competitionClub.findMany({
    where: { gameId, competition: { seasonId, division: { not: null } } }, select: { clubId: true },
  });
  if (entries.length) return entries.map(({ clubId }) => clubId);
  const clubs = await database.gameClub.findMany({ where: { gameId }, select: { id: true } });
  return clubs.map(({ id }) => id);
}
