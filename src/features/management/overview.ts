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
  const visibleLedger = ledger.slice(0, ledgerPageSize);
  const winFixtureIds = visibleLedger.flatMap(({ sourceKey }) => sourceKey.startsWith("win:") ? [sourceKey.slice(4)] : []);
  const competitionIds = visibleLedger.flatMap(({ sourceKey }) => {
    const [kind, competitionId] = sourceKey.split(":");
    return kind === "title" || kind === "award-scorer" || kind === "award-goalkeeper" ? [competitionId] : [];
  });
  const awardPlayerIds = visibleLedger.flatMap(({ sourceKey }) => {
    const [kind, , playerId] = sourceKey.split(":");
    return kind === "award-scorer" || kind === "award-goalkeeper" ? [playerId] : [];
  });
  const [prizeFixtures, prizeCompetitions, prizePlayers] = await Promise.all([
    database.fixture.findMany({
      where: { gameId, id: { in: winFixtureIds } },
      select: {
        id: true, homeClubId: true, homeScore: true, awayScore: true,
        homeClub: { select: { name: true } }, awayClub: { select: { name: true } }, competition: { select: { name: true } },
      },
    }),
    database.competition.findMany({ where: { gameId, id: { in: competitionIds } }, select: { id: true, name: true } }),
    database.player.findMany({ where: { gameId, id: { in: awardPlayerIds } }, select: { id: true, firstName: true, lastName: true } }),
  ]);
  const fixturesById = new Map(prizeFixtures.map((fixture) => [fixture.id, fixture]));
  const competitionsById = new Map(prizeCompetitions.map((competition) => [competition.id, competition.name]));
  const playersById = new Map(prizePlayers.map((player) => [player.id, `${player.firstName} ${player.lastName}`]));
  const describedLedger = visibleLedger.map((entry) => {
    const [kind, referenceId, playerId] = entry.sourceKey.split(":");
    if (kind === "win") {
      const fixture = fixturesById.get(referenceId);
      if (!fixture) return { ...entry, description: "Vitória" };
      const opponent = fixture.homeClubId === entry.clubId ? fixture.awayClub.name : fixture.homeClub.name;
      const score = fixture.homeScore === null || fixture.awayScore === null ? "" : ` por ${fixture.homeScore} × ${fixture.awayScore}`;
      return { ...entry, description: `Vitória${score} sobre ${opponent} · ${fixture.competition.name}` };
    }
    if (kind === "title") return { ...entry, description: `Título · ${competitionsById.get(referenceId) ?? "Competição"}` };
    if (kind === "award-scorer") return {
      ...entry, description: `Artilharia · ${playersById.get(playerId) ?? "Jogador"} · ${competitionsById.get(referenceId) ?? "Competição"}`,
    };
    if (kind === "award-goalkeeper") return {
      ...entry, description: `Goleiro menos vazado · ${playersById.get(playerId) ?? "Goleiro"} · ${competitionsById.get(referenceId) ?? "Competição"}`,
    };
    return { ...entry, description: null };
  });
  const matchday = nextMatchday(season.currentRound, season.calendarStartRound);
  return {
    club, season, roster, players, partners, deals, ledger: describedLedger, hasMore: ledger.length > ledgerPageSize,
    balance: club.budgetCents || (!club.ledger.length ? startingBudgets[club.currentDivision] : 0n),
    offers, history, matchday, marketOpen: marketIsOpen(matchday), coachReputation: game.coachReputation,
  };
}
