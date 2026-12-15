import {
  CareerTier,
  Division,
  Entitlement,
  GameStatus,
  SeasonStatus,
  type PrismaClient,
} from "@/generated/prisma/client";
import { CATALOG_YEAR, newCareerCatalogVersion } from "@/domain/catalog";
import { initialStadiumCapacity } from "@/domain/management/rules";
import { canCreatePremiumCareer } from "@/features/billing/premium-access";
import { ensureSeasonCalendar } from "@/features/competitions/calendar-store";
import { completeSeasonRound } from "@/features/competitions/progress";
import { recordFirstClub } from "@/features/management/coach";
import { openClubAccounts, settleRoundFinances } from "@/features/management/finances";
import { simulateMarket } from "@/features/management/market";
import { prepareWorldSquads } from "@/features/squad/season-roster";
import { lockCareer } from "@/infrastructure/database/game-repository";

import { readActiveLiveRound } from "./live-round";
import { readPlayedMatches, simulateRoundMatches } from "./round-matches";
import type { RoundView } from "./round-types";

type CreateCareerInput =
  | { idempotencyKey: string; name: string; tier: "FREE" }
  | { clubId: string; idempotencyKey: string; name: string; tier: "PREMIUM" };

export class CareerRuleError extends Error {
  constructor(
    message: string,
    readonly code: "CLUB_NOT_ELIGIBLE" | "FORBIDDEN" | "LIMIT_REACHED" | "NOT_FOUND" | "ROUND_CHANGED",
  ) {
    super(message);
  }
}

export function maximumCareers(value = process.env.MAX_CAREERS_PER_USER): number {
  const configured = Number.parseInt(value ?? "3", 10);
  return Number.isSafeInteger(configured) && configured > 0 ? configured : 3;
}

export async function listCareers(database: PrismaClient, userId: string) {
  const games = await database.game.findMany({
    where: { userId },
    include: {
      clubs: { select: { id: true, clubId: true, name: true, shortName: true, currentDivision: true } },
      seasons: { orderBy: { sequence: "desc" }, take: 1 },
    },
    orderBy: { updatedAt: "desc" },
  });

  return games.map((game) => ({
    id: game.id,
    name: game.name,
    status: game.status,
    tier: game.tier,
    version: game.version,
    club: game.clubs.find((club) => club.id === game.managedClubId) ?? null,
    season: game.seasons[0] ?? null,
  }));
}

export async function createCareer(
  database: PrismaClient,
  userId: string,
  input: CreateCareerInput,
  random: () => number = Math.random,
  catalogVersion = newCareerCatalogVersion(),
) {
  return database.$transaction(async (transaction) => {
    const [user] = await transaction.$queryRaw<{ entitlement: Entitlement }[]>`
      SELECT entitlement::text AS entitlement FROM users WHERE id = ${userId} FOR UPDATE
    `;
    if (!user) throw new CareerRuleError("Usuário não encontrado.", "NOT_FOUND");
    const existing = await transaction.game.findUnique({
      where: { userId_creationKey: { userId, creationKey: input.idempotencyKey } },
    });
    if (existing) return existing;

    const count = await transaction.game.count({ where: { userId, status: GameStatus.ACTIVE } });
    if (count >= maximumCareers()) throw new CareerRuleError("Limite de carreiras atingido.", "LIMIT_REACHED");
    if (input.tier === "PREMIUM" && !canCreatePremiumCareer(user.entitlement)) {
      throw new CareerRuleError("Assinatura Premium necessária.", "FORBIDDEN");
    }

    const eligible = await transaction.clubSeason.findMany({
      where: { year: CATALOG_YEAR, catalogVersion, reserve: false, ...(input.tier === "FREE" ? { division: Division.D } : { clubId: input.clubId }) },
      include: { club: true }, orderBy: { ranking: "asc" },
    });
    const selected = input.tier === "FREE" ? eligible[Math.floor(random() * eligible.length)] : eligible[0];
    if (!selected) throw new CareerRuleError("Clube não elegível para a temporada.", "CLUB_NOT_ELIGIBLE");

    const game = await transaction.game.create({
      data: {
        creationKey: input.idempotencyKey,
        name: input.name,
        tier: input.tier === "FREE" ? CareerTier.FREE : CareerTier.PREMIUM,
        userId,
        catalogVersion,
      },
    });
    const gameClub = await transaction.gameClub.create({
      data: {
        clubId: selected.clubId,
        currentDivision: selected.division,
        gameId: game.id,
        name: selected.club.name,
        shortName: selected.club.shortName,
        stadiumCapacity: initialStadiumCapacity[selected.division],
      },
    });
    const season = await transaction.season.create({
      data: {
        gameId: game.id,
        sequence: 1,
        status: SeasonStatus.ACTIVE,
        year: selected.year,
      },
    });
    const calendar = await ensureSeasonCalendar(transaction, season, game.catalogVersion);
    if (calendar.calendarStartRound === null) throw new CareerRuleError("Catálogo da temporada incompleto.", "CLUB_NOT_ELIGIBLE");
    const started = await transaction.game.update({
      where: { id: game.id },
      data: { managedClubId: gameClub.id },
    });
    await prepareWorldSquads(transaction, calendar, started);
    await openClubAccounts(transaction, calendar);
    await recordFirstClub(transaction, started, calendar);
    return started;
  }, { timeout: 30_000 });
}

export async function deleteCareer(database: PrismaClient, userId: string, gameId: string) {
  const deleted = await database.game.deleteMany({ where: { id: gameId, userId } });
  if (deleted.count !== 1) throw new CareerRuleError("Carreira não encontrada.", "NOT_FOUND");
  return { id: gameId };
}

export async function advanceCareerRound(
  database: PrismaClient,
  userId: string,
  gameId: string,
  idempotencyKey: string,
  expectedRound?: number,
  expectedYear?: number,
) {
  return database.$transaction(async (transaction) => {
    const game = await lockCareer(transaction, userId, gameId);
    if (!game || game.status !== GameStatus.ACTIVE) throw new CareerRuleError("Carreira não encontrada.", "NOT_FOUND");
    const previous = await transaction.gameCommand.findUnique({
      where: { gameId_idempotencyKey: { gameId, idempotencyKey } },
    });
    let season = await transaction.season.findFirst({
      where: { gameId, status: SeasonStatus.ACTIVE }, orderBy: { sequence: "desc" },
    });
    if (!season) throw new CareerRuleError("Carreira não encontrada.", "NOT_FOUND");
    if (previous) {
      const matches = await readPlayedMatches(transaction, { gameId, id: { in: previous.fixtureIds } });
      return {
        ...previous, seasonYear: previous.seasonYear ?? season.year, managedClubId: game.managedClubId, matches,
        activeYear: season.year, activeRound: season.currentRound, live: null,
      };
    }

    if (game.liveRound) throw new CareerRuleError("Há uma partida em andamento.", "ROUND_CHANGED");

    if ((expectedRound !== undefined && season.currentRound !== expectedRound) ||
        (expectedYear !== undefined && season.year !== expectedYear)) {
      throw new CareerRuleError("A rodada já foi atualizada.", "ROUND_CHANGED");
    }
    season = await ensureSeasonCalendar(transaction, season, game.catalogVersion);
    const resultingRound = season.currentRound + 1;
    await recordFirstClub(transaction, game, season);
    await simulateMarket(transaction, game, season, resultingRound);
    const tactic = await transaction.tactic.findUnique({ where: { gameId } });
    const fixtureIds = await simulateRoundMatches(transaction, game, season, tactic);
    await settleRoundFinances(transaction, season, resultingRound, fixtureIds);
    await transaction.season.update({ where: { id: season.id }, data: { currentRound: resultingRound } });
    const active = await completeSeasonRound(transaction, game, season, resultingRound);
    await transaction.game.update({
      where: { id: gameId },
      data: { version: { increment: 1 }, managedClubId: active.managedClubId },
    });
    const command = await transaction.gameCommand.create({
      data: { gameId, idempotencyKey, resultingRound, fixtureIds, seasonYear: season.year },
    });
    const matches = await readPlayedMatches(transaction, { gameId, id: { in: fixtureIds } });
    return { ...command, seasonYear: season.year, ...active, matches, live: null };
  }, { timeout: 30_000 });
}

export async function getLatestRound(database: PrismaClient, userId: string, gameId: string): Promise<RoundView> {
  const game = await database.game.findFirst({
    where: { id: gameId, userId },
    include: { seasons: { where: { status: { in: [SeasonStatus.ACTIVE, SeasonStatus.FINISHED] } }, orderBy: { sequence: "desc" }, take: 2 } },
  });
  const season = game?.seasons.find((entry) => entry.status === SeasonStatus.ACTIVE);
  if (!game || !season) throw new CareerRuleError("Carreira não encontrada.", "NOT_FOUND");
  const live = await readActiveLiveRound(database, game, season);
  if (live) return live;
  const result = season.currentRound === 0 ? game.seasons.find((entry) => entry.status === SeasonStatus.FINISHED) ?? season : season;
  const matches = await readPlayedMatches(database, {
    gameId, round: result.currentRound, competition: { seasonId: result.id },
  });
  return {
    managedClubId: game.managedClubId, resultingRound: result.currentRound, seasonYear: result.year, matches,
    activeYear: season.year, activeRound: season.currentRound, live: null,
  };
}
