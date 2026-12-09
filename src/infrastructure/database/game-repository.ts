import type { PrismaClient } from "@/generated/prisma/client";

type GameDatabase = Pick<PrismaClient, "game">;

export function listGamesForUser(database: GameDatabase, userId: string) {
  return database.game.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
  });
}

export function findGameForUser(
  database: GameDatabase,
  userId: string,
  gameId: string,
) {
  return database.game.findFirst({
    where: {
      id: gameId,
      userId,
    },
  });
}
