import {
  PlayerPosition,
  PlayerStatus,
  TrainingFocus,
  type PrismaClient,
  type TacticalStyle,
} from "@/generated/prisma/client";

export class SquadRuleError extends Error {}

const positionGroup = {
  [PlayerPosition.GOALKEEPER]: "GK",
  [PlayerPosition.RIGHT_BACK]: "DEF",
  [PlayerPosition.LEFT_BACK]: "DEF",
  [PlayerPosition.CENTER_BACK]: "DEF",
  [PlayerPosition.DEFENSIVE_MIDFIELDER]: "MID",
  [PlayerPosition.MIDFIELDER]: "MID",
  [PlayerPosition.ATTACKING_MIDFIELDER]: "MID",
  [PlayerPosition.WINGER]: "ATT",
  [PlayerPosition.FORWARD]: "ATT",
} as const;

const requirements = {
  "4-4-2": { GK: 1, DEF: 4, MID: 4, ATT: 2 },
  "4-3-3": { GK: 1, DEF: 4, MID: 3, ATT: 3 },
  "3-5-2": { GK: 1, DEF: 3, MID: 5, ATT: 2 },
} as const;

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
    where: { gameId, clubId: game.managedClubId, ...(position ? { position } : {}) },
    orderBy: sort === "name" ? [{ firstName: "asc" }, { lastName: "asc" }] : { overall: "desc" },
  });
}

export async function saveTactic(
  database: PrismaClient,
  userId: string,
  gameId: string,
  input: {
    formation: keyof typeof requirements;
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

  const counts = { GK: 0, DEF: 0, MID: 0, ATT: 0 };
  for (const player of selected.filter((player) => input.starters.includes(player.id))) {
    counts[positionGroup[player.position]] += 1;
  }
  if (JSON.stringify(counts) !== JSON.stringify(requirements[input.formation])) {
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
  const game = await database.game.findFirst({ where: { id: gameId, userId } });
  if (!game?.managedClubId) throw new SquadRuleError("Carreira não encontrada.");
  const players = await database.player.findMany({ where: { gameId, clubId: game.managedClubId } });

  await database.$transaction([
    database.gameClub.update({ where: { id: game.managedClubId }, data: { trainingFocus: focus } }),
    ...players.map((player) =>
      database.player.update({
        where: { id: player.id },
        data: {
          fitness: Math.max(0, Math.min(100, player.fitness + (focus === TrainingFocus.FITNESS ? 5 : focus === TrainingFocus.MORALE ? -1 : 2))),
          morale: Math.max(0, Math.min(100, player.morale + (focus === TrainingFocus.MORALE ? 5 : focus === TrainingFocus.FITNESS ? -1 : 1))),
        },
      }),
    ),
  ]);
}
