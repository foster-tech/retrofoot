import {
  CareerTier,
  Division,
  Entitlement,
  GameStatus,
  SeasonStatus,
  type PrismaClient,
} from "@/generated/prisma/client";
import { buildInitialSquad } from "@/features/squad/initial-squad";

type CreateCareerInput =
  | { idempotencyKey: string; name: string; tier: "FREE" }
  | { clubId: string; idempotencyKey: string; name: string; tier: "PREMIUM" };

export class CareerRuleError extends Error {
  constructor(
    message: string,
    readonly code: "CLUB_NOT_ELIGIBLE" | "FORBIDDEN" | "LIMIT_REACHED" | "NOT_FOUND",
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
) {
  return database.$transaction(async (transaction) => {
    const game = await transaction.game.findFirst({
      where: { id: gameId, userId },
      include: { seasons: { where: { status: SeasonStatus.ACTIVE }, take: 1 } },
    });
    if (!game || !game.seasons[0]) {
      throw new CareerRuleError("Carreira não encontrada.", "NOT_FOUND");
    }

    const previous = await transaction.gameCommand.findUnique({
      where: { gameId_idempotencyKey: { gameId, idempotencyKey } },
    });
    if (previous) return previous;

    const season = await transaction.season.update({
      where: { id: game.seasons[0].id },
      data: { currentRound: { increment: 1 } },
    });
    const players = await transaction.player.findMany({ where: { gameId } });
    for (const player of players) {
      const injuryRounds = Math.max(0, player.injuryRounds - 1);
      const suspensionRounds = Math.max(0, player.suspensionRounds - 1);
      await transaction.player.update({
        where: { id: player.id },
        data: {
          fitness: Math.min(100, player.fitness + 2),
          injuryRounds,
          suspensionRounds,
          status:
            injuryRounds > 0
              ? "INJURED"
              : suspensionRounds > 0
                ? "SUSPENDED"
                : "AVAILABLE",
        },
      });
    }
    await transaction.game.update({
      where: { id: gameId },
      data: { version: { increment: 1 } },
    });
    return transaction.gameCommand.create({
      data: { gameId, idempotencyKey, resultingRound: season.currentRound },
    });
  });
}
