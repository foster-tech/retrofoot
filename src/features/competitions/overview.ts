import { rulesForCatalog } from "@/domain/catalog";
import type { KnockoutDecision } from "@/domain/competitions/knockout";
import type { LeagueOutcome } from "@/domain/competitions/pyramid";
import type { PrismaClient } from "@/generated/prisma/client";

import { readIndividualAwards } from "./individual-awards";
import { phaseFixtureFields, phaseTables } from "./progress";

const phaseNames: Record<string, string> = {
  league: "Turno e returno", classification: "Classificação", "promotion-groups": "Grupos de acesso",
  "regional-groups": "Grupos regionais", "round-of-32": "Segunda fase", "round-of-16": "Oitavas",
  quarterfinals: "Quartas", semifinals: "Semifinais", final: "Final",
};
const cupNames = ["Primeira fase", "Segunda fase", "Oitavas", "Quartas", "Semifinais", "Final"];

export async function getCompetitionOverview(
  database: PrismaClient,
  userId: string,
  gameId: string,
  options: { ano?: string; torneio?: string; fase?: string; rodada?: string; aba?: string },
) {
  const game = await database.game.findFirst({
    where: { id: gameId, userId },
    select: {
      managedClubId: true, catalogVersion: true,
      clubs: { select: { id: true, name: true } },
      seasons: { where: { status: { in: ["ACTIVE", "FINISHED"] } }, orderBy: { year: "desc" }, select: { id: true, year: true } },
    },
  });
  if (!game) return null;
  const season = game.seasons.find(({ year }) => String(year) === options.ano) ?? game.seasons[0];
  const seasons = game.seasons.map(({ year }) => year);
  if (!season) return { seasons, season: null, competition: null } as const;

  const rules = rulesForCatalog(game.catalogVersion);
  const competitions = await database.competition.findMany({
    where: { seasonId: season.id, rulesVersion: rules.version },
    select: { id: true, type: true, division: true, name: true, outcome: true, entries: { where: { clubId: game.managedClubId ?? "" }, select: { clubId: true } } },
    orderBy: [{ type: "asc" }, { division: "asc" }],
  });
  const competition = competitions.find((entry) => (entry.division ?? "copa") === options.torneio) ??
    competitions.find((entry) => entry.division && entry.entries.length) ?? competitions[0];
  if (!competition) return { seasons, season, competition: null } as const;

  const [fixtures, awards] = await Promise.all([
    database.fixture.findMany({
      where: { competitionId: competition.id }, select: { ...phaseFixtureFields, decider: true }, orderBy: [{ round: "asc" }, { tieNumber: "asc" }, { id: "asc" }],
    }),
    options.aba === "premiacoes" ? readIndividualAwards(database, gameId, competition.id) : Promise.resolve(null),
  ]);
  const league = competition.division ? rules.leagues[competition.division] : undefined;
  const phases = [...new Set(fixtures.flatMap((fixture) => fixture.phase === null ? [] : [fixture.phase]))].map((index) => ({
    index, name: league ? phaseNames[league.phases[index].id] : cupNames[index],
  })).sort((a, b) => a.index - b.index);
  const phase = phases.find(({ index }) => String(index) === options.fase) ?? phases.at(-1);
  const inPhase = fixtures.filter((fixture) => fixture.phase === phase?.index);
  const ties = new Map<number, (typeof inPhase)[number][]>();
  for (const fixture of inPhase) {
    if (fixture.tieNumber === null) continue;
    const legs = ties.get(fixture.tieNumber) ?? [];
    legs.push(fixture);
    ties.set(fixture.tieNumber, legs);
  }
  const rounds = [...new Set(inPhase.map((fixture) => fixture.round))];
  const round = rounds.find((entry) => String(entry) === options.rodada) ??
    inPhase.find((fixture) => fixture.status === "SCHEDULED")?.round ?? rounds.at(-1);
  return {
    seasons, season, competition, phases, phase, rounds, round, awards,
    clubs: new Map(game.clubs.map(({ id, name }) => [id, name])),
    managedClubId: game.managedClubId,
    tournaments: competitions.map(({ division, name }) => ({ key: division ?? "copa", name })),
    outcome: competition.outcome as LeagueOutcome | null,
    bracket: [...ties].sort(([a], [b]) => a - b).map(([number, legs]) => ({
      number, legs, decider: legs.at(-1)?.decider as KnockoutDecision | null,
    })),
    games: inPhase.filter((fixture) => fixture.round === round).map((fixture) => ({
      ...fixture, decider: fixture.decider as KnockoutDecision | null,
    })),
    tables: league ? phaseTables(inPhase, league, competition.id) : [],
  };
}
