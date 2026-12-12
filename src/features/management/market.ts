import { marketIsOpen, maximumSquad, minimumSquad, nextMatchday, playerValue } from "@/domain/management/rules";
import { positionGroup } from "@/domain/simulation/lineups";
import type { Game, Prisma, PrismaClient, Season } from "@/generated/prisma/client";
import { prepareWorldSquads } from "@/features/squad/season-roster";

import { lockManagement, ManagementError, participatingClubIds } from "./context";
import { openClubAccounts, postLedger } from "./finances";

type Terms = { salaryCents: bigint; years: number; expectedClubId?: string; expectedYear?: number };
type Offer = Terms & { requestKey: string; playerId: string; feeCents: bigint; buyerId: string; sellerId: string; kind: "buy" | "sell" | "ai" };
export type TransferInput = Terms & { requestKey: string; playerId: string; feeCents: bigint; partnerId?: string; kind: "buy" | "sell" };

function checkTerms({ salaryCents, years }: Terms) {
  if (salaryCents < 1n || salaryCents > 100_000_000n || !Number.isInteger(years) || years < 1 || years > 5) {
    throw new ManagementError("invalid");
  }
}

function checkContext({ expectedClubId, expectedYear }: Terms, clubId: string, year: number) {
  if ((expectedClubId && expectedClubId !== clubId) || (expectedYear && expectedYear !== year)) throw new ManagementError("stale");
}

async function fulfillOffer(database: Prisma.TransactionClient, season: Season, offer: Offer, round: number) {
  checkTerms(offer);
  if (offer.feeCents < 0n || offer.feeCents > 100_000_000_000n || offer.sellerId === offer.buyerId) throw new ManagementError("invalid");
  const { gameId } = season;
  const player = await database.player.findFirst({
    where: { id: offer.playerId, gameId, clubId: offer.sellerId, departureYear: null, status: "AVAILABLE" },
  });
  const buyer = await database.gameClub.findFirst({ where: { id: offer.buyerId, gameId } });
  if (!player || !buyer) throw new ManagementError("unavailable");
  const rosters = await database.player.findMany({
    where: { gameId, clubId: { in: [offer.sellerId, buyer.id] }, departureYear: null }, select: { clubId: true, position: true, salaryCents: true },
  });
  const selling = rosters.filter(({ clubId }) => clubId === offer.sellerId);
  const buying = rosters.filter(({ clubId }) => clubId === buyer.id);
  const group = positionGroup[player.position];
  const floor = { GK: 1, DEF: 4, MID: 4, ATT: 2 }[group];
  if (selling.length <= minimumSquad || buying.length >= maximumSquad ||
      selling.filter(({ position }) => positionGroup[position] === group).length <= floor) throw new ManagementError("squad");
  const salary = buying.reduce((total, entry) => total + entry.salaryCents, offer.salaryCents);
  if (buyer.budgetCents < offer.feeCents + (salary + 3n) / 4n + buyer.wageArrearsCents) throw new ManagementError("budget");

  const value = playerValue(player.overall);
  const priceAccepted = offer.kind === "sell" ? offer.feeCents <= value : offer.feeCents >= value;
  const accepted = priceAccepted && offer.salaryCents * 5n >= player.salaryCents * 4n;
  const deal = await database.transferDeal.create({
    data: {
      gameId, year: season.year, round, playerId: player.id, sellerId: offer.sellerId, buyerId: buyer.id,
      accepted, requestKey: offer.requestKey, feeCents: offer.feeCents, salaryCents: offer.salaryCents, years: offer.years,
    },
  });
  if (accepted) {
    await database.player.update({ where: { id: player.id }, data: {
      clubId: buyer.id, shirtNumber: null, salaryCents: offer.salaryCents, contractEndsYear: season.year + offer.years - 1,
    } });
    await postLedger(database, season, round, [
      { clubId: offer.sellerId, kind: "TRANSFER_IN", amountCents: offer.feeCents, sourceKey: `transfer:${deal.id}` },
      { clubId: buyer.id, kind: "TRANSFER_OUT", amountCents: -offer.feeCents, sourceKey: `transfer:${deal.id}` },
    ]);
  }
  return deal;
}

export function proposeTransfer(database: PrismaClient, userId: string, gameId: string, input: TransferInput) {
  return database.$transaction(async (transaction) => {
    const { game, season } = await lockManagement(transaction, userId, gameId);
    if (!/^[0-9a-f-]{36}$/i.test(input.requestKey)) throw new ManagementError("invalid");
    const previous = await transaction.transferDeal.findUnique({ where: { gameId_requestKey: { gameId, requestKey: input.requestKey } } });
    if (previous) return previous;
    checkContext(input, game.managedClubId, season.year);
    if (!marketIsOpen(nextMatchday(season.currentRound, season.calendarStartRound))) throw new ManagementError("window");
    const player = await transaction.player.findFirst({ where: { id: input.playerId, gameId, departureYear: null }, select: { clubId: true } });
    if (!player) throw new ManagementError("unavailable");
    const buying = input.kind === "buy";
    const partnerId = buying ? player.clubId : input.partnerId;
    if (!partnerId || partnerId === game.managedClubId || (!buying && player.clubId !== game.managedClubId)) throw new ManagementError("unavailable");
    const active = await participatingClubIds(transaction, gameId, season.id);
    if (!active.includes(partnerId) || !active.includes(game.managedClubId)) throw new ManagementError("unavailable");
    await openClubAccounts(transaction, season);
    return fulfillOffer(transaction, season, {
      ...input, sellerId: buying ? partnerId : game.managedClubId, buyerId: buying ? game.managedClubId : partnerId,
    }, season.currentRound);
  });
}

export function renewContract(database: PrismaClient, userId: string, gameId: string, playerId: string, terms: Terms) {
  return database.$transaction(async (transaction) => {
    const { game, season } = await lockManagement(transaction, userId, gameId);
    checkTerms(terms);
    checkContext(terms, game.managedClubId, season.year);
    const player = await transaction.player.findFirst({ where: { id: playerId, gameId, clubId: game.managedClubId, departureYear: null } });
    if (!player || terms.salaryCents * 5n < player.salaryCents * 4n) throw new ManagementError("invalid");
    const end = season.year + terms.years - 1;
    if (end <= player.contractEndsYear && !(end === player.contractEndsYear && terms.salaryCents === player.salaryCents)) {
      throw new ManagementError("invalid");
    }
    await openClubAccounts(transaction, season);
    const club = await transaction.gameClub.findUniqueOrThrow({ where: { id: game.managedClubId } });
    const { _sum } = await transaction.player.aggregate({
      where: { gameId, clubId: club.id, departureYear: null }, _sum: { salaryCents: true },
    });
    const salary = (_sum.salaryCents ?? 0n) - player.salaryCents + terms.salaryCents;
    if (club.budgetCents < (salary + 3n) / 4n + club.wageArrearsCents) throw new ManagementError("budget");
    return transaction.player.update({ where: { id: player.id }, data: { salaryCents: terms.salaryCents, contractEndsYear: end } });
  });
}

export async function simulateMarket(database: Prisma.TransactionClient, game: Game, season: Season, round: number) {
  const day = nextMatchday(season.currentRound, season.calendarStartRound);
  if (season.calendarStartRound === null || (day !== 1 && day !== 25)) return;
  const requestKey = `ai:${season.sequence}:${round}`;
  if (await database.transferDeal.findUnique({ where: { gameId_requestKey: { gameId: game.id, requestKey } } })) return;
  await prepareWorldSquads(database, season, game);
  await openClubAccounts(database, season);
  const ids = (await participatingClubIds(database, game.id, season.id)).filter((id) => id !== game.managedClubId);
  const clubs = await database.gameClub.findMany({
    where: { gameId: game.id, id: { in: ids }, budgetCents: { gt: 0n } }, orderBy: [{ budgetCents: "desc" }, { id: "asc" }], take: 5,
  });
  const market = await database.player.findMany({
    where: { gameId: game.id, clubId: { in: ids }, departureYear: null, status: "AVAILABLE", position: { not: "GOALKEEPER" } },
    orderBy: [{ overall: "desc" }, { id: "asc" }], take: 12,
  });
  for (const player of market) {
    const buyer = clubs.find(({ id }) => id !== player.clubId);
    if (!buyer) return;
    try {
      await fulfillOffer(database, season, {
        requestKey, playerId: player.id, sellerId: player.clubId, buyerId: buyer.id, kind: "ai",
        feeCents: playerValue(player.overall), salaryCents: player.salaryCents > 0n ? player.salaryCents : 750_000n, years: 3,
      }, round);
      return;
    } catch (error) {
      if (!(error instanceof ManagementError) || (error.code !== "squad" && error.code !== "budget")) throw error;
    }
  }
}
