import { z } from "zod";

import { maximumSquad } from "../management/rules";
import type { positionGroup } from "../simulation/lineups";
import rosterFile from "./data/corinthians-retrofoot-2026-26.json";

const primaryPositionSchema = z.enum(["GK", "RB", "LB", "CB", "CDM", "CM", "CAM", "LW", "RW", "ST"]);
const secondaryPositionSchema = z.enum([...primaryPositionSchema.options, "CF", "LM", "RM"]);
const playerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  shirtNumber: z.number().int().min(1).max(99),
  birthDate: z.iso.date(),
  age: z.number().int().min(15).max(50),
  nationality: z.string().regex(/^[A-Z]{3}$/),
  primaryPosition: primaryPositionSchema,
  secondaryPositions: z.array(secondaryPositionSchema),
  strength: z.number().int().min(1).max(100),
  potential: z.number().int().min(1).max(100),
}).strict().refine(({ strength, potential }) => potential >= strength, "Potencial menor que a força atual.");

const fileSchema = z.object({
  team: z.literal("Sport Club Corinthians Paulista"),
  season: z.literal(2026),
  referenceDate: z.literal("2026-12-14"),
  playerCount: z.literal(maximumSquad),
  ratingScale: z.object({ min: z.literal(1), max: z.literal(100) }).strict(),
  players: z.array(playerSchema).length(maximumSquad),
}).strict().superRefine(({ playerCount, players }, context) => {
  if (playerCount !== players.length) {
    context.addIssue({ code: "custom", message: "Quantidade de jogadores divergente." });
  }
  if (new Set(players.map(({ name }) => name.toLocaleLowerCase("pt-BR"))).size !== players.length) {
    context.addIssue({ code: "custom", message: "Nome repetido no elenco." });
  }
  if (new Set(players.map(({ shirtNumber }) => shirtNumber)).size !== players.length) {
    context.addIssue({ code: "custom", message: "Número de camisa repetido no elenco." });
  }
});

type SourcePosition = z.infer<typeof primaryPositionSchema>;
type GamePosition = keyof typeof positionGroup;

const positionMap = {
  GK: "GOALKEEPER",
  RB: "RIGHT_BACK",
  LB: "LEFT_BACK",
  CB: "CENTER_BACK",
  CDM: "DEFENSIVE_MIDFIELDER",
  CM: "MIDFIELDER",
  CAM: "ATTACKING_MIDFIELDER",
  LW: "WINGER",
  RW: "WINGER",
  ST: "FORWARD",
} as const satisfies Record<SourcePosition, GamePosition>;

const parsed = fileSchema.parse(rosterFile);

export type CatalogSquadPlayer = {
  readonly name: string;
  readonly shirtNumber: number;
  readonly birthDate: string;
  readonly position: GamePosition;
  readonly overall: number;
  readonly potential: number;
};

export const corinthians2026Roster: readonly CatalogSquadPlayer[] = parsed.players.map((player) => ({
  name: player.name,
  shirtNumber: player.shirtNumber,
  birthDate: player.birthDate,
  position: positionMap[player.primaryPosition],
  overall: player.strength,
  potential: player.potential,
}));

type ClubIdentity = { readonly clubId: string; readonly name: string; readonly shortName: string };

export function rosterOverrideForClub(club: ClubIdentity) {
  const identity = `${club.clubId} ${club.name} ${club.shortName}`
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
  return /(?:^|[^a-z])corinthians(?:[^a-z]|$)/.test(identity) ? corinthians2026Roster : undefined;
}
