import { marketIsOpen, nextMatchday, startingBudgets } from "@/domain/management/rules";
import type { PrismaClient } from "@/generated/prisma/client";

import { participatingClubIds } from "./context";

export const ledgerPageSize = 20;

export async function readManagement(database: PrismaClient, userId: string, gameId: string, ledgerPage: number) {
  const game = await database.game.findFirst({
    where: { id: gameId, userId, status: "ACTIVE" },
    select: { managedClubId: true, coachReputation: true, seasons: { where: { status: "ACTIVE" }, orderBy: { sequence: "desc" }, take: 1 } },
  });
  const season = game?.seasons[0];
  const clubId = game?.managedClubId;
  if (!clubId || !season) return null;
  const others = (await participatingClubIds(database, gameId, season.id)).filter((id) => id !== clubId);
  const playerFields = {
    id: true, firstName: true, lastName: true, birthDate: true, position: true, overall: true, potential: true,
    salaryCents: true, contractEndsYear: true, status: true,
  } as const;
  const [club, roster, players, partners, deals, ledger, offers, history] = await Promise.all([
    database.gameClub.findUnique({ where: { gameId_id: { gameId, id: clubId } }, include: { ledger: { where: { sourceKey: "opening" }, select: { id: true }, take: 1 } } }),
    database.player.findMany({ where: { gameId, clubId, departureYear: null }, select: playerFields, orderBy: [{ contractEndsYear: "asc" }, { overall: "desc" }] }),
    database.player.findMany({ where: { gameId, clubId: { in: others }, departureYear: null, status: "AVAILABLE" }, select: { ...playerFields, club: { select: { name: true } } }, orderBy: [{ overall: "desc" }, { id: "asc" }], take: 25 }),
    database.gameClub.findMany({ where: { gameId, id: { in: others } }, select: { id: true, name: true, currentDivision: true }, orderBy: [{ currentDivision: "asc" }, { name: "asc" }] }),
    database.transferDeal.findMany({ where: { gameId, OR: [{ buyerId: clubId }, { sellerId: clubId }] }, include: { player: { select: playerFields }, buyer: { select: { name: true } }, seller: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 12 }),
    database.clubLedger.findMany({ where: { gameId, clubId }, orderBy: [{ year: "desc" }, { round: "desc" }, { createdAt: "desc" }, { id: "desc" }], skip: ledgerPage * ledgerPageSize, take: ledgerPageSize + 1 }),
    database.coachOffer.findMany({ where: { gameId, year: season.year }, include: { club: { select: { name: true, currentDivision: true } } }, orderBy: { requiredReputation: "desc" } }),
    database.coachMove.findMany({ where: { gameId }, include: { club: { select: { name: true } } }, orderBy: [{ year: "desc" }, { round: "desc" }, { createdAt: "desc" }] }),
  ]);
  if (!club) return null;
  const matchday = nextMatchday(season.currentRound, season.calendarStartRound);
  return {
    club, season, roster, players, partners, deals, ledger: ledger.slice(0, ledgerPageSize), hasMore: ledger.length > ledgerPageSize,
    balance: club.budgetCents || (!club.ledger.length ? startingBudgets[club.currentDivision] : 0n),
    offers, history, matchday, marketOpen: marketIsOpen(matchday), coachReputation: game.coachReputation,
  };
}
