import { nextStadiumExpansion } from "@/domain/management/rules";
import type { PrismaClient } from "@/generated/prisma/client";

import { lockManagement, ManagementError } from "./context";
import { openClubAccounts, postLedger } from "./finances";

type StadiumContext = { expectedCapacity: number; expectedClubId: string; expectedYear: number };

export function expandStadium(database: PrismaClient, userId: string, gameId: string, expected: StadiumContext) {
  return database.$transaction(async (transaction) => {
    const { game, season } = await lockManagement(transaction, userId, gameId);
    if (expected.expectedClubId !== game.managedClubId || expected.expectedYear !== season.year) throw new ManagementError("stale");
    await openClubAccounts(transaction, season);
    const club = await transaction.gameClub.findUniqueOrThrow({ where: { gameId_id: { gameId, id: game.managedClubId } } });
    if (club.stadiumCapacity !== expected.expectedCapacity) throw new ManagementError("stale");
    const expansion = nextStadiumExpansion(club.stadiumCapacity);
    if (!expansion) throw new ManagementError("stadiumLimit");
    if (club.budgetCents < expansion.costCents) throw new ManagementError("stadiumBudget");
    await postLedger(transaction, season, season.currentRound, [{
      clubId: club.id,
      kind: "STADIUM",
      amountCents: -expansion.costCents,
      sourceKey: `stadium:${club.stadiumCapacity}:${expansion.nextCapacity}`,
    }]);
    return transaction.gameClub.update({
      where: { gameId_id: { gameId, id: club.id } },
      data: { stadiumCapacity: expansion.nextCapacity },
    });
  });
}
