import { nextMatchday, reputationForDivision, seasonReputation } from "@/domain/management/rules";
import type { LeagueOutcome } from "@/domain/competitions/pyramid";
import type { Division, Game, Prisma, PrismaClient, Season } from "@/generated/prisma/client";

import { lockManagement, ManagementError, participatingClubIds } from "./context";

export async function recordFirstClub(database: Prisma.TransactionClient, game: Game, season: Season) {
  if (game.managedClubId && !await database.coachMove.count({ where: { gameId: game.id } })) {
    await database.coachMove.create({ data: {
      gameId: game.id, clubId: game.managedClubId, year: season.year, round: season.currentRound, kind: "STARTED",
    } });
  }
}

export async function assessCoach(
  database: Prisma.TransactionClient, game: Game, finished: Season, next: Season,
  standings: Record<Division, LeagueOutcome>, inheritedClubId: string | null,
) {
  const original = game.managedClubId;
  if (!original) return inheritedClubId;
  await recordFirstClub(database, game, finished);
  const league = Object.values(standings).find(({ ranking }) => ranking.includes(original));
  if (!league) return inheritedClubId;
  const position = league.ranking.indexOf(original) + 1;
  const relegated = league.relegated.includes(original);
  const reputation = seasonReputation(game.coachReputation, position, league.ranking.length, league.promoted.includes(original), relegated);
  const active = await participatingClubIds(database, game.id, next.id);
  const clubs = await database.gameClub.findMany({
    where: { gameId: game.id, id: { in: active, not: original } }, orderBy: [{ currentDivision: "asc" }, { name: "asc" }, { id: "asc" }],
  });
  const qualified = clubs.filter((club) => reputation >= reputationForDivision[club.currentDivision]);
  const dismissed = relegated && position === league.ranking.length && reputation < 45;
  const fallback = clubs.find((club) => club.currentDivision === "D")?.id;
  const managed = inheritedClubId === original && dismissed && fallback ? fallback : inheritedClubId;

  await database.game.update({ where: { id: game.id }, data: { coachReputation: reputation } });
  if (managed && managed !== original) {
    await database.coachMove.create({ data: { gameId: game.id, clubId: managed, year: next.year, round: 0, kind: "DISMISSED" } });
    await database.tactic.deleteMany({ where: { gameId: game.id } });
  }
  if (position <= league.ranking.length / 2) {
    await database.coachOffer.createMany({
      data: qualified.filter(({ id }) => id !== managed).slice(0, 3).map((club) => ({
        gameId: game.id, clubId: club.id, year: next.year, requiredReputation: reputationForDivision[club.currentDivision],
      })),
      skipDuplicates: true,
    });
  }
  return managed;
}

export function acceptCoachOffer(database: PrismaClient, userId: string, gameId: string, offerId: string) {
  return database.$transaction(async (transaction) => {
    const { game, season } = await lockManagement(transaction, userId, gameId);
    const offer = await transaction.coachOffer.findFirst({ where: { id: offerId, gameId, year: season.year } });
    if (!offer) throw new ManagementError("unavailable");
    if (offer.acceptedAt) return offer;
    if (season.sequence < 2 || nextMatchday(season.currentRound, season.calendarStartRound) > 4 || game.coachReputation < offer.requiredReputation ||
        await transaction.coachOffer.count({ where: { gameId, year: season.year, acceptedAt: { not: null } } })) throw new ManagementError("stale");
    const clubs = await participatingClubIds(transaction, gameId, season.id);
    if (!clubs.includes(offer.clubId) || offer.clubId === game.managedClubId) throw new ManagementError("unavailable");
    await recordFirstClub(transaction, game, season);
    await transaction.tactic.deleteMany({ where: { gameId } });
    await transaction.game.update({ where: { id: gameId }, data: { managedClubId: offer.clubId, version: { increment: 1 } } });
    await transaction.coachMove.create({ data: { gameId, clubId: offer.clubId, year: season.year, round: season.currentRound, kind: "HIRED" } });
    return transaction.coachOffer.update({ where: { id: offer.id }, data: { acceptedAt: new Date() } });
  });
}
