import {
  advanceLiveMatch,
  createLiveMatch,
  liveFormation,
  liveMatchResult,
  livePlayerStamina,
  LiveMatchRuleError,
  resolveLivePenalty,
  resumeLiveMatch,
  substituteLivePlayer,
  updateLiveTactic,
  type LiveMatchState,
  type MatchSide,
} from "@/domain/simulation/live-match";
import type { Formation } from "@/domain/simulation/lineups";
import type { TacticalInput } from "@/domain/simulation/tactics";
import { GameStatus, Prisma, SeasonStatus, type Game, type PrismaClient, type Season } from "@/generated/prisma/client";
import { ensureSeasonCalendar } from "@/features/competitions/calendar-store";
import { completeSeasonRound } from "@/features/competitions/progress";
import { recordFirstClub } from "@/features/management/coach";
import { settleRoundFinances } from "@/features/management/finances";
import { simulateMarket } from "@/features/management/market";
import { lockCareer } from "@/infrastructure/database/game-repository";

import {
  persistRoundResults,
  prepareRoundMatches,
  readMatchesFromResults,
  readPlayedMatches,
  simulatePreparedMatch,
  type PreparedFixture,
  type RoundSimulationResult,
} from "./round-matches";
import type { RoundView } from "./round-types";

type StoredLiveRound = {
  version: 1;
  idempotencyKey: string;
  seasonId: string;
  seasonYear: number;
  round: number;
  results: RoundSimulationResult[];
  managed: {
    fixture: Pick<PreparedFixture, "id" | "homeClubId" | "awayClubId" | "seed" | "maxSubstitutions">;
    side: MatchSide;
    match: LiveMatchState;
  };
};

export type LiveRoundAction =
  | { action: "TICK"; expectedMinute: number; minutes: number }
  | { action: "RESUME"; expectedMinute: number }
  | { action: "SUBSTITUTE"; expectedMinute: number; inPlayerId: string; outPlayerId?: string }
  | { action: "TACTIC"; expectedMinute: number; formation: Formation; tactic: TacticalInput }
  | { action: "PENALTY"; expectedMinute: number; playerId: string };

export class LiveRoundError extends Error {
  constructor(message: string, readonly code: "INVALID_ACTION" | "NOT_FOUND" | "NO_LIVE_ROUND" | "ROUND_CHANGED") {
    super(message);
  }
}

function storedLiveRound(value: Prisma.JsonValue | null): StoredLiveRound | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const candidate = value as Record<string, unknown>;
  return candidate.version === 1 && typeof candidate.seasonId === "string" && typeof candidate.round === "number"
    ? value as unknown as StoredLiveRound : null;
}

function discipline(events: RoundSimulationResult["events"]) {
  const result = { home: 0, away: 0 };
  for (const event of events) {
    if (event.type === "YELLOW_CARD") result[event.side] += 1;
    if (event.type === "RED_CARD") result[event.side] += 3;
  }
  return result;
}

function managedResult(live: StoredLiveRound): RoundSimulationResult {
  const result = liveMatchResult(live.managed.match);
  const cards = discipline(result.events);
  return {
    ...live.managed.fixture,
    homeScore: result.statistics.home.goals,
    awayScore: result.statistics.away.goals,
    events: result.events,
    statistics: result.statistics,
    participation: result.participation,
    homeDiscipline: cards.home,
    awayDiscipline: cards.away,
  };
}

function allResults(live: StoredLiveRound) {
  return [...live.results, managedResult(live)];
}

async function liveRoundView(
  database: Pick<Prisma.TransactionClient, "fixture">,
  game: Pick<Game, "managedClubId">,
  season: Season,
  live: StoredLiveRound,
): Promise<RoundView> {
  const matches = await readMatchesFromResults(database, allResults(live));
  const current = live.managed.match[live.managed.side];
  return {
    managedClubId: game.managedClubId,
    resultingRound: live.round,
    seasonYear: live.seasonYear,
    activeYear: season.year,
    activeRound: season.currentRound,
    matches,
    live: {
      minute: live.managed.match.minute,
      pause: live.managed.match.pause,
      managedFixtureId: live.managed.fixture.id,
      managedSide: live.managed.side,
      managedTeam: {
        active: current.active.map((entry) => ({
          ...entry.player,
          stamina: livePlayerStamina(entry, current, live.managed.match.minute),
        })),
        reserves: current.reserves.map((player) => ({ ...player, stamina: Math.round(player.fitness) })),
        formation: liveFormation(current),
        tactic: current.tactic,
        substitutions: current.statistics.substitutions,
        maxSubstitutions: live.managed.fixture.maxSubstitutions,
      },
    },
  };
}

async function finishRound(
  database: Prisma.TransactionClient,
  game: Game,
  season: Season,
  idempotencyKey: string,
  round: number,
  results: RoundSimulationResult[],
) {
  const fixtureIds = await persistRoundResults(database, game, season, results);
  await settleRoundFinances(database, season, round, fixtureIds);
  await database.season.update({ where: { id: season.id }, data: { currentRound: round } });
  const active = await completeSeasonRound(database, game, season, round);
  await database.game.update({
    where: { id: game.id },
    data: { version: { increment: 1 }, managedClubId: active.managedClubId, liveRound: Prisma.DbNull },
  });
  const command = await database.gameCommand.create({
    data: { gameId: game.id, idempotencyKey, resultingRound: round, fixtureIds, seasonYear: season.year },
  });
  const matches = await readPlayedMatches(database, { gameId: game.id, id: { in: fixtureIds } });
  return {
    ...command, seasonYear: season.year, ...active, managedClubId: active.managedClubId, matches, live: null,
  } satisfies RoundView & typeof command;
}

export async function readActiveLiveRound(
  database: Pick<Prisma.TransactionClient, "fixture">,
  game: Game,
  season: Season,
) {
  const live = storedLiveRound(game.liveRound);
  return live && live.seasonId === season.id ? liveRoundView(database, game, season, live) : null;
}

export async function startLiveRound(
  database: PrismaClient,
  userId: string,
  gameId: string,
  idempotencyKey: string,
  expectedRound?: number,
  expectedYear?: number,
) {
  return database.$transaction(async (transaction) => {
    const game = await lockCareer(transaction, userId, gameId);
    if (!game || game.status !== GameStatus.ACTIVE) throw new LiveRoundError("Carreira não encontrada.", "NOT_FOUND");
    let season = await transaction.season.findFirst({
      where: { gameId, status: SeasonStatus.ACTIVE }, orderBy: { sequence: "desc" },
    });
    if (!season) throw new LiveRoundError("Temporada não encontrada.", "NOT_FOUND");
    const previous = await transaction.gameCommand.findUnique({
      where: { gameId_idempotencyKey: { gameId, idempotencyKey } },
    });
    if (previous) {
      const matches = await readPlayedMatches(transaction, { gameId, id: { in: previous.fixtureIds } });
      return {
        ...previous, seasonYear: previous.seasonYear ?? season.year, managedClubId: game.managedClubId,
        matches, activeYear: season.year, activeRound: season.currentRound, live: null,
      };
    }
    const current = storedLiveRound(game.liveRound);
    if (current) return liveRoundView(transaction, game, season, current);
    if ((expectedRound !== undefined && season.currentRound !== expectedRound) ||
        (expectedYear !== undefined && season.year !== expectedYear)) {
      throw new LiveRoundError("A rodada já foi atualizada.", "ROUND_CHANGED");
    }

    season = await ensureSeasonCalendar(transaction, season, game.catalogVersion);
    const round = season.currentRound + 1;
    await recordFirstClub(transaction, game, season);
    await simulateMarket(transaction, game, season, round);
    const tactic = await transaction.tactic.findUnique({ where: { gameId } });
    const prepared = await prepareRoundMatches(transaction, game, season, tactic);
    const managed = prepared.find((fixture) =>
      fixture.homeClubId === game.managedClubId || fixture.awayClubId === game.managedClubId,
    );
    if (!managed || !game.managedClubId) {
      return finishRound(transaction, game, season, idempotencyKey, round, prepared.map(simulatePreparedMatch));
    }
    const side: MatchSide = managed.homeClubId === game.managedClubId ? "home" : "away";
    const live: StoredLiveRound = {
      version: 1,
      idempotencyKey,
      seasonId: season.id,
      seasonYear: season.year,
      round,
      results: prepared.filter(({ id }) => id !== managed.id).map(simulatePreparedMatch),
      managed: {
        fixture: {
          id: managed.id, homeClubId: managed.homeClubId, awayClubId: managed.awayClubId,
          seed: managed.seed, maxSubstitutions: managed.maxSubstitutions,
        },
        side,
        match: createLiveMatch(managed.home, managed.away),
      },
    };
    await transaction.game.update({
      where: { id: gameId }, data: { liveRound: live as unknown as Prisma.InputJsonValue },
    });
    return liveRoundView(transaction, game, season, live);
  }, { timeout: 30_000 });
}

export async function updateLiveRound(
  database: PrismaClient,
  userId: string,
  gameId: string,
  input: LiveRoundAction,
) {
  return database.$transaction(async (transaction) => {
    const game = await lockCareer(transaction, userId, gameId);
    if (!game || game.status !== GameStatus.ACTIVE) throw new LiveRoundError("Carreira não encontrada.", "NOT_FOUND");
    const current = storedLiveRound(game.liveRound);
    if (!current) throw new LiveRoundError("Não há partida em andamento.", "NO_LIVE_ROUND");
    const season = await transaction.season.findUnique({ where: { id: current.seasonId } });
    if (!season || season.status !== SeasonStatus.ACTIVE) throw new LiveRoundError("Temporada indisponível.", "NOT_FOUND");
    if (input.expectedMinute !== current.managed.match.minute && input.action !== "RESUME") {
      return liveRoundView(transaction, game, season, current);
    }

    try {
      const match = (() => {
        switch (input.action) {
          case "TICK": return advanceLiveMatch(current.managed.match, {
            managedSide: current.managed.side,
            maxSubstitutions: current.managed.fixture.maxSubstitutions,
            minutes: input.minutes,
            seed: current.managed.fixture.seed,
          });
          case "RESUME": return resumeLiveMatch(current.managed.match, current.managed.fixture.maxSubstitutions);
          case "SUBSTITUTE": return substituteLivePlayer(current.managed.match, {
            inPlayerId: input.inPlayerId,
            outPlayerId: input.outPlayerId,
            managedSide: current.managed.side,
            maxSubstitutions: current.managed.fixture.maxSubstitutions,
          });
          case "TACTIC": return updateLiveTactic(
            current.managed.match,
            current.managed.side,
            input.tactic,
            input.formation,
          );
          case "PENALTY": return resolveLivePenalty(current.managed.match, {
            managedSide: current.managed.side,
            playerId: input.playerId,
            seed: current.managed.fixture.seed,
          });
        }
      })();
      const updated: StoredLiveRound = { ...current, managed: { ...current.managed, match } };
      if (match.minute >= 90 && !match.pause) {
        return finishRound(transaction, game, season, current.idempotencyKey, current.round, allResults(updated));
      }
      await transaction.game.update({
        where: { id: gameId }, data: { liveRound: updated as unknown as Prisma.InputJsonValue },
      });
      return liveRoundView(transaction, game, season, updated);
    } catch (error) {
      if (error instanceof LiveMatchRuleError) throw new LiveRoundError(error.message, "INVALID_ACTION");
      throw error;
    }
  }, { timeout: 30_000 });
}
