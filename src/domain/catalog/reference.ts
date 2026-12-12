import { z } from "zod";

import { maximumSquad } from "../management/rules";
import { positionGroup } from "../simulation/lineups";
import { compactSeasonRules } from "./editions";
import { CATALOG_YEAR } from "./season-2027";
import { DIVISIONS, type CatalogClub } from "./types";
import { assertValidSeasonDefinition } from "./validation";

const source = z.enum(["CBF", "BID", "CLUBE"]);
const sourceUrl = z.url({ protocol: /^https$/ });
const playerName = z.string().trim().min(2).max(120).transform((name) => name.replace(/\s+/g, " "))
  .refine((name) => name.split(" ")[0].length <= 80);
const position = z.custom<keyof typeof positionGroup>(
  (value) => typeof value === "string" && Object.hasOwn(positionGroup, value),
);

export const referenceRosterSchema = z.array(z.object({ name: playerName, source, sourceUrl, position: position.optional() }).strict())
  .max(maximumSquad)
  .refine((players) => new Set(players.map(({ name }) => name.toLocaleLowerCase("pt-BR"))).size === players.length, "Nome repetido no elenco.");

const referenceFile = z.object({
  version: z.string().max(40).regex(/^retrofoot-real-[a-z0-9.-]+$/),
  referenceDate: z.iso.date(),
  clubs: z.array(z.object({
    slug: z.string().max(90).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    name: z.string().trim().min(2).max(160),
    shortName: z.string().trim().min(1).max(40),
    stateCode: z.string().regex(/^[A-Z]{2}$/),
    division: z.enum(DIVISIONS),
    ranking: z.number().int().positive(),
    source,
    sourceUrl,
    reserve: z.boolean().optional(),
    roster: referenceRosterSchema.optional(),
  }).strict()),
}).strict();

export function readReferenceCatalog(input: unknown) {
  const record = referenceFile.parse(input);
  const clubs: CatalogClub[] = record.clubs.map((club) => ({
    ...club, id: `real-${club.slug}`, year: CATALOG_YEAR, catalogVersion: record.version,
  }));
  assertValidSeasonDefinition(clubs, compactSeasonRules);
  const reserveRanks = clubs.filter(({ reserve }) => reserve).map(({ ranking }) => ranking);
  if (reserveRanks.length !== compactSeasonRules.leagues.D.relegationSlots || new Set(reserveRanks).size !== reserveRanks.length) {
    throw new Error("Informe quatro clubes distintos de reserva para a Série D.");
  }
  return { ...record, clubs };
}
