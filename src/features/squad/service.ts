import {
  PlayerPosition,
  PlayerStatus,
  TrainingFocus,
  type PrismaClient,
  type TacticalStyle,
} from "@/generated/prisma/client";
import { fitsFormation, type Formation } from "@/domain/simulation/lineups";
import { lockCareer } from "@/infrastructure/database/game-repository";

export class SquadRuleError extends Error {}

export async function listRoster(
  database: PrismaClient,
  userId: string,
  gameId: string,
  position?: PlayerPosition,
  sort: "name" | "overall" = "overall",
) {
  const game = await database.game.findFirst({ where: { id: gameId, userId } });
  if (!game?.managedClubId) throw new SquadRuleError("Carreira não encontrada.");
  return database.player.findMany({
    where: { gameId, clubId: game.managedClubId, departureYear: null, ...(position ? { position } : {}) },
    orderBy: sort === "name" ? [{ firstName: "asc" }, { lastName: "asc" }] : { overall: "desc" },
  });
}

export async function saveTactic(
  database: PrismaClient,
  userId: string,
  gameId: string,
  input: {
    formation: Formation;
    pressing: number;
    reserves: string[];
    starters: string[];
    style: TacticalStyle;
    tempo: number;
  },
) {
  const allIds = [...input.starters, ...input.reserves];
  if (new Set(allIds).size !== allIds.length) throw new SquadRuleError("Atletas duplicados.");
  const players = await listRoster(database, userId, gameId);
  const selected = players.filter((player) => allIds.includes(player.id));
  if (selected.length !== allIds.length) throw new SquadRuleError("Atleta inválido.");
  if (selected.some((player) => player.status !== PlayerStatus.AVAILABLE)) {
    throw new SquadRuleError("Atleta indisponível.");
  }

  const positions = selected.filter((player) => input.starters.includes(player.id)).map((player) => player.position);
  if (!fitsFormation(positions, input.formation)) {
    throw new SquadRuleError("Posições incompatíveis com a formação.");
  }

  return database.tactic.upsert({
    where: { gameId },
    update: input,
    create: { gameId, ...input },
  });
}

export async function applyTraining(
  database: PrismaClient,
  userId: string,
  gameId: string,
  focus: TrainingFocus,
) {
  await database.$transaction(async (transaction) => {
    const game = await lockCareer(transaction, userId, gameId);
    if (!game?.managedClubId) throw new SquadRuleError("Carreira não encontrada.");
    const players = await transaction.player.findMany({ where: { gameId, clubId: game.managedClubId, departureYear: null } });
    await transaction.gameClub.update({ where: { id: game.managedClubId }, data: { trainingFocus: focus } });
    for (const player of players) {
      await transaction.player.update({
        where: { id: player.id },
        data: {
          fitness: Math.max(0, Math.min(100, player.fitness + (focus === TrainingFocus.FITNESS ? 5 : focus === TrainingFocus.MORALE ? -1 : 2))),
          morale: Math.max(0, Math.min(100, player.morale + (focus === TrainingFocus.MORALE ? 5 : focus === TrainingFocus.FITNESS ? -1 : 1))),
        },
      });
    }
  });
}
