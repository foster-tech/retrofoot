import type { Prisma, PrismaClient } from "@/generated/prisma/client";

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

export async function lockCareer(transaction: Prisma.TransactionClient, userId: string, gameId: string) {
  const [locked] = await transaction.$queryRaw<{ id: string }[]>`
    SELECT id FROM games WHERE id = ${gameId} AND user_id = ${userId} FOR UPDATE
  `;
  return locked ? transaction.game.findUnique({ where: { id: gameId } }) : null;
}
