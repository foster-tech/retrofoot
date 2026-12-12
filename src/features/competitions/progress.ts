import { isReferenceCatalog, rulesForCatalog } from "@/domain/catalog";
import type { LeagueRules } from "@/domain/catalog/types";
import { cupPhaseDates, knockout, phaseDates, roundRobin, seasonDates, snakeGroups } from "@/domain/competitions/calendar";
import { decideKnockout } from "@/domain/competitions/knockout";
import type { LeagueOutcome } from "@/domain/competitions/pyramid";
import { orderStandings, standings, type PlayedScore, type Standing } from "@/domain/competitions/standings";
import type { Competition, Game, Prisma, Season } from "@/generated/prisma/client";
import { assessCoach } from "@/features/management/coach";
import { openClubAccounts, postLedger } from "@/features/management/finances";
import { prepareWorldSquads, renewSeasonSquads } from "@/features/squad/season-roster";

import { persistSchedule, startNextSeason } from "./calendar-store";
import { individualAwardPrizeCents, readIndividualAwards } from "./individual-awards";

export const phaseFixtureFields = {
  id: true, round: true, phase: true, groupNumber: true, tieNumber: true, simulationSeed: true,
  homeClubId: true, awayClubId: true, homeScore: true, awayScore: true,
  homeDiscipline: true, awayDiscipline: true, status: true,
} satisfies Prisma.FixtureSelect;

type PhaseFixture = Prisma.FixtureGetPayload<{ select: typeof phaseFixtureFields }>;

function playedScores(fixtures: PhaseFixture[]): PlayedScore[] {
  return fixtures.flatMap((fixture) => fixture.status === "PLAYED" && fixture.homeScore !== null && fixture.awayScore !== null
    ? [{ ...fixture, homeScore: fixture.homeScore, awayScore: fixture.awayScore }] : []);
}

export function phaseTables(fixtures: PhaseFixture[], league: LeagueRules, competitionId: string) {
  const groups = new Map<number, PhaseFixture[]>();
  for (const fixture of fixtures) {
    if (fixture.groupNumber === null) continue;
    const group = groups.get(fixture.groupNumber) ?? [];
    group.push(fixture);
    groups.set(fixture.groupNumber, group);
  }
  return [...groups].sort(([a], [b]) => a - b).map(([number, matches]) => {
    const members = [...new Set(matches.flatMap(({ homeClubId, awayClubId }) => [homeClubId, awayClubId]))];
    return { number, rows: standings(members, playedScores(matches), league, `${competitionId}:${number}`) };
  });
}

function rankAcrossGroups(groups: Standing[][], league: LeagueRules, seed: string) {
  return Array.from({ length: Math.max(...groups.map((group) => group.length)) }, (_, place) =>
    orderStandings(groups.map((group) => group[place]).filter(Boolean), [], league, seed),
  ).flat();
}

function pairGroupQualifiers(groups: Standing[][], total: number) {
  const count = total / groups.length;
  return Array.from({ length: count / 2 }, (_, index) => groups.flatMap((group, position) => [
    group[index].clubId, groups[(position + 1) % groups.length][count - 1 - index].clubId,
  ])).flat();
}

async function finishKnockout(
  database: Prisma.TransactionClient, competition: Competition, fixtures: PhaseFixture[], legs: number, extraTime: boolean,
) {
  const ties = new Map<number, PhaseFixture[]>();
  for (const match of fixtures) {
    if (match.tieNumber === null) throw new Error("Missing tie number");
    const tie = ties.get(match.tieNumber) ?? [];
    tie.push(match);
    ties.set(match.tieNumber, tie);
  }
  const winners: string[] = [];
  for (const [, tie] of [...ties].sort(([a], [b]) => a - b)) {
    const scores = playedScores(tie);
    if (scores.length !== legs || tie.length !== legs) throw new Error("Incomplete knockout tie");
    const last = scores[scores.length - 1];
    const prior = scores.length > 1 ? scores[0] : null;
    const decision = decideKnockout(last.homeClubId, last.awayClubId, {
      home: last.homeScore + (prior?.awayScore ?? 0), away: last.awayScore + (prior?.homeScore ?? 0),
    }, extraTime, tie[tie.length - 1].simulationSeed ?? `${competition.id}:${last.homeClubId}:${last.awayClubId}`);
    await database.fixture.update({ where: { id: tie[tie.length - 1].id }, data: { decider: decision } });
    winners.push(decision.winnerClubId);
  }
  return winners;
}

export async function completeSeasonRound(database: Prisma.TransactionClient, game: Game, season: Season, round: number) {
  const current = { activeYear: season.year, activeRound: round, managedClubId: game.managedClubId };
  if (season.calendarStartRound === null) return current;
  const rules = rulesForCatalog(game.catalogVersion);
  const dates = seasonDates(rules, season.calendarStartRound);
  const phaseEnds = [
    ...Object.values(rules.leagues).flatMap((league) => phaseDates(league.phases, dates.league)),
    ...cupPhaseDates(rules.cup.legsByPhase, dates.cup),
  ];
  if (!phaseEnds.some((phase) => phase.at(-1) === round)) return current;
  const competitions = await database.competition.findMany({
    where: { seasonId: season.id, rulesVersion: rules.version },
  });
  const outcomes = new Map(competitions.flatMap((competition) =>
    competition.outcome ? [[competition.id, competition.outcome as LeagueOutcome] as const] : [],
  ));
  for (const competition of competitions) {
    const league: LeagueRules | undefined = competition.division ? rules.leagues[competition.division] : undefined;
    const phases = league ? phaseDates(league.phases, dates.league) : cupPhaseDates(rules.cup.legsByPhase, dates.cup);
    const phase = phases.findIndex((weeks) => weeks.at(-1) === round);
    if (phase === -1) continue;
    const fixtures = await database.fixture.findMany({
      where: { competitionId: competition.id, phase }, select: phaseFixtureFields, orderBy: { round: "asc" },
    });
    if (fixtures.length === 0 || playedScores(fixtures).length !== fixtures.length) throw new Error("Competition phase is incomplete");

    const previous = outcomes.get(competition.id);
    const outcome: LeagueOutcome = previous ?? {
      ranking: [...new Set(fixtures.flatMap(({ homeClubId, awayClubId }) => [homeClubId, awayClubId]))],
      promoted: [], relegated: [], champion: null,
    };
    const phaseRule = league?.phases[phase];
    const nextPhase = league?.phases[phase + 1];
    const nextDates = phases[phase + 1];
    let nextSeeds: string[];

    if (!league || phaseRule?.format === "KNOCKOUT") {
      const winners = await finishKnockout(database, competition, fixtures, phases[phase].length,
        !league && phase + 1 >= rules.cup.extraTimeFromPhase);
      const winningClubs = new Set(winners);
      outcome.ranking = [...winners, ...outcome.ranking.filter((club) => !winningClubs.has(club))];
      if (league && winners.length === league.promotionSlots && !outcome.promoted.length) outcome.promoted = winners;
      nextSeeds = winners;
    } else {
      const groups = phaseTables(fixtures, league, competition.id).map(({ rows }) => rows);
      const ranked = rankAcrossGroups(groups, league, competition.id);
      const ids = ranked.map(({ clubId }) => clubId);
      const currentTeams = new Set(ids);
      outcome.ranking = [...ids, ...outcome.ranking.filter((club) => !currentTeams.has(club))];
      if (phase === 0 && league.relegationSlots) {
        const candidates = groups.length === 1 ? ranked : orderStandings(groups.map((group) => group[group.length - 1]), [], league, competition.id);
        outcome.relegated = candidates.slice(-league.relegationSlots).map(({ clubId }) => clubId);
      }
      if (league.promotionSlots && (!nextDates || phaseRule?.qualify === league.promotionSlots)) {
        outcome.promoted = ids.slice(0, league.promotionSlots);
      }
      nextSeeds = nextPhase?.format === "KNOCKOUT" && groups.length > 1 && nextPhase.participants > groups.length
        ? pairGroupQualifiers(groups, nextPhase.participants) : ids.slice(0, nextPhase?.participants);
    }

    if (!nextDates) {
      outcome.champion = outcome.ranking[0];
      const awards = await readIndividualAwards(database, game.id, competition.id);
      const entries = [{
        clubId: outcome.champion, kind: "PRIZE", amountCents: 150_000_000n, sourceKey: `title:${competition.id}`,
      }] satisfies Parameters<typeof postLedger>[3];
      const scorer = awards.scorers[0];
      const goalkeeper = awards.goalkeepers[0];
      if (scorer) entries.push({
        clubId: scorer.clubId, kind: "PRIZE", amountCents: individualAwardPrizeCents,
        sourceKey: `award-scorer:${competition.id}:${scorer.playerId}`,
      });
      if (goalkeeper) entries.push({
        clubId: goalkeeper.clubId, kind: "PRIZE", amountCents: individualAwardPrizeCents,
        sourceKey: `award-goalkeeper:${competition.id}:${goalkeeper.playerId}`,
      });
      await postLedger(database, season, round, entries);
    } else {
      const schedule = nextPhase?.format === "GROUPS"
        ? roundRobin(snakeGroups(nextSeeds, nextPhase.groups ?? 1), nextDates, phase + 1, nextPhase.legs)
        : knockout(nextSeeds, nextDates, phase + 1);
      await persistSchedule(database, game.id, competition.id, schedule);
    }
    await database.competition.update({ where: { id: competition.id }, data: { outcome } });
    outcomes.set(competition.id, outcome);
  }

  if (round !== dates.finalRound) return current;
  const leagues = Object.fromEntries(competitions.flatMap((competition) => {
    const outcome = outcomes.get(competition.id);
    return competition.division && outcome?.champion ? [[competition.division, outcome]] : [];
  })) as Parameters<typeof startNextSeason>[3];
  if (Object.keys(leagues).length !== 4 || !competitions.some((competition) => competition.type === "CUP" && outcomes.get(competition.id)?.champion)) {
    throw new Error("Cannot finish a season with unfinished competitions");
  }
  const next = await startNextSeason(database, game, season, leagues);
  const updatedGame = { ...game, managedClubId: next.managedClubId };
  if (isReferenceCatalog(game.catalogVersion)) await prepareWorldSquads(database, next.season, updatedGame);
  await renewSeasonSquads(database, game, next.season);
  await openClubAccounts(database, next.season);
  const managedClubId = await assessCoach(database, game, season, next.season, leagues, next.managedClubId);
  return { activeYear: season.year + 1, activeRound: 0, managedClubId };
}
