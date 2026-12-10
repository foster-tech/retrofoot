import {
  CareerTier,
  Division,
  Entitlement,
  GameStatus,
  SeasonStatus,
  type PrismaClient,
} from "@/generated/prisma/client";
import { buildInitialSquad } from "@/features/squad/initial-squad";
import { lockCareer } from "@/infrastructure/database/game-repository";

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

function maxCareers(): number {
  const configured = Number.parseInt(process.env.MAX_CAREERS_PER_USER ?? "3", 10);
  return Number.isSafeInteger(configured) && configured > 0 ? configured : 3;
}

export async function listCareers(database: PrismaClient, userId: string) {
  const games = await database.game.findMany({
    where: { userId },
    include: {
      clubs: true,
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
) {
  const existing = await database.game.findUnique({
    where: { userId_creationKey: { userId, creationKey: input.idempotencyKey } },
  });
  if (existing) return existing;

  const [user, careerCount] = await Promise.all([
    database.user.findUnique({ where: { id: userId } }),
    database.game.count({ where: { userId, status: GameStatus.ACTIVE } }),
  ]);

  if (!user) throw new CareerRuleError("Usuário não encontrado.", "NOT_FOUND");
  if (careerCount >= maxCareers()) {
    throw new CareerRuleError("Limite de carreiras atingido.", "LIMIT_REACHED");
  }
  if (input.tier === "PREMIUM" && user.entitlement !== Entitlement.PREMIUM) {
    throw new CareerRuleError("Assinatura Premium necessária.", "FORBIDDEN");
  }

  const eligible = await database.clubSeason.findMany({
    where: {
      year: 2027,
      ...(input.tier === "FREE"
        ? { division: Division.D }
        : { clubId: input.clubId }),
    },
    include: { club: true },
    orderBy: { ranking: "asc" },
  });

  const selected =
    input.tier === "FREE"
      ? eligible[Math.floor(random() * eligible.length)]
      : eligible[0];
  if (!selected) {
    throw new CareerRuleError("Clube não elegível para a temporada.", "CLUB_NOT_ELIGIBLE");
  }

  return database.$transaction(async (transaction) => {
    const game = await transaction.game.create({
      data: {
        creationKey: input.idempotencyKey,
        name: input.name,
        tier: input.tier === "FREE" ? CareerTier.FREE : CareerTier.PREMIUM,
        userId,
      },
    });
    const gameClub = await transaction.gameClub.create({
      data: {
        clubId: selected.clubId,
        currentDivision: selected.division,
        gameId: game.id,
        name: selected.club.name,
        shortName: selected.club.shortName,
      },
    });
    await transaction.player.createMany({ data: buildInitialSquad(game.id, gameClub.id) });
    await transaction.season.create({
      data: {
        gameId: game.id,
        sequence: 1,
        status: SeasonStatus.ACTIVE,
        year: selected.year,
      },
    });
    return transaction.game.update({
      where: { id: game.id },
      data: { managedClubId: gameClub.id },
    });
  });
}

export async function advanceCareerRound(
  database: PrismaClient,
  userId: string,
  gameId: string,
  idempotencyKey: string,
  expectedRound?: number,
) {
  return database.$transaction(async (transaction) => {
    const game = await lockCareer(transaction, userId, gameId);
    if (!game) throw new CareerRuleError("Carreira não encontrada.", "NOT_FOUND");
    const previous = await transaction.gameCommand.findUnique({
      where: { gameId_idempotencyKey: { gameId, idempotencyKey } },
    });
    if (previous) {
      const matches = await readPlayedMatches(transaction, { gameId, id: { in: previous.fixtureIds } });
      return { ...previous, managedClubId: game.managedClubId, matches };
    }

    const season = await transaction.season.findFirst({
      where: { gameId, status: SeasonStatus.ACTIVE }, orderBy: { sequence: "desc" },
    });
    if (!season) throw new CareerRuleError("Carreira não encontrada.", "NOT_FOUND");
    if (expectedRound !== undefined && season.currentRound !== expectedRound) {
      throw new CareerRuleError("A rodada já foi atualizada.", "ROUND_CHANGED");
    }
    const tactic = await transaction.tactic.findUnique({ where: { gameId } });
    const fixtureIds = await simulateRoundMatches(transaction, game, season, tactic);
    const resultingRound = season.currentRound + 1;
    await transaction.season.update({ where: { id: season.id }, data: { currentRound: resultingRound } });
    await transaction.game.update({
      where: { id: gameId },
      data: { version: { increment: 1 } },
    });
    const command = await transaction.gameCommand.create({
      data: { gameId, idempotencyKey, resultingRound, fixtureIds },
    });
    const matches = await readPlayedMatches(transaction, { gameId, id: { in: fixtureIds } });
    return { ...command, managedClubId: game.managedClubId, matches };
  }, { timeout: 15_000 });
}

export async function getLatestRound(database: PrismaClient, userId: string, gameId: string): Promise<RoundView> {
  const game = await database.game.findFirst({
    where: { id: gameId, userId },
    include: { seasons: { where: { status: SeasonStatus.ACTIVE }, orderBy: { sequence: "desc" }, take: 1 } },
  });
  const season = game?.seasons[0];
  if (!game || !season) throw new CareerRuleError("Carreira não encontrada.", "NOT_FOUND");
  const matches = await readPlayedMatches(database, {
    gameId, round: season.currentRound, competition: { seasonId: season.id },
  });
  return { managedClubId: game.managedClubId, resultingRound: season.currentRound, matches };
}
