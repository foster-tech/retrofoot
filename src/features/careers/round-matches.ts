import { formations, selectLineup, type MatchPlayer } from "@/domain/simulation/lineups";
import { defaultSubstitutions, simulateMatch, simulationVersion } from "@/domain/simulation/match";
import { initialStadiumCapacity } from "@/domain/management/rules";
import { type Game, type Prisma, type Season, type Tactic } from "@/generated/prisma/client";
import { friendlyRulesVersion } from "@/features/competitions/calendar-store";
import { buildRivalSquad } from "@/features/squad/initial-squad";

import type { PlayedMatch } from "./round-types";

const gameClubFields = { select: { id: true, name: true } } as const;
const resultFields = {
  id: true,
  attendance: true,
  gateRevenueCents: true,
  events: true,
  statistics: true,
  decider: true,
  competition: { select: { name: true } },
  homeClub: gameClubFields,
  awayClub: gameClubFields,
} satisfies Prisma.FixtureSelect;

export async function readPlayedMatches(database: Pick<Prisma.TransactionClient, "fixture">, where: Prisma.FixtureWhereInput) {
  const fixtures = await database.fixture.findMany({
    where: { ...where, status: "PLAYED", simulationVersion: { gt: 0 } },
    orderBy: { id: "asc" },
    select: resultFields,
  });
  return fixtures.map((fixture): PlayedMatch => ({
    ...fixture,
    gateRevenueCents: fixture.gateRevenueCents?.toString() ?? null,
    competition: fixture.competition.name,
    events: fixture.events as PlayedMatch["events"],
    statistics: fixture.statistics as PlayedMatch["statistics"],
    decider: fixture.decider as PlayedMatch["decider"],
  }));
}

async function scheduleFriendly(database: Prisma.TransactionClient, game: Game, season: Season, round: number) {
  if (!game.managedClubId || await database.competition.count({
    where: { seasonId: season.id, rulesVersion: { not: friendlyRulesVersion } },
  })) return;

  const home = await database.gameClub.findUnique({ where: { gameId_id: { gameId: game.id, id: game.managedClubId } } });
  if (!home) return;
  const rivals = await database.clubSeason.findMany({
    where: { year: season.year, division: home.currentDivision, clubId: { not: home.clubId } },
    orderBy: { ranking: "asc" },
    include: { club: true },
    take: 3,
  });
  const rival = rivals[(round - 1) % rivals.length];
  if (!rival) return;

  const opponent = await database.gameClub.upsert({
    where: { gameId_clubId: { gameId: game.id, clubId: rival.clubId } },
    update: {},
    create: {
      gameId: game.id, clubId: rival.clubId, currentDivision: rival.division,
      name: rival.club.name, shortName: rival.club.shortName,
      stadiumCapacity: initialStadiumCapacity[rival.division],
    },
  });
  const competition = await database.competition.upsert({
    where: { seasonId_type_name: { seasonId: season.id, type: "LEAGUE", name: "Amistosos" } },
    update: {},
    create: {
      gameId: game.id, seasonId: season.id, type: "LEAGUE", name: "Amistosos",
      rulesVersion: friendlyRulesVersion, rules: { maxSubstitutions: defaultSubstitutions },
    },
  });
  await database.competitionClub.createMany({
    data: [home.id, opponent.id].map((clubId) => ({ gameId: game.id, competitionId: competition.id, clubId })),
    skipDuplicates: true,
  });
  await database.fixture.create({
    data: {
      gameId: game.id, competitionId: competition.id, round,
      homeClubId: round % 2 ? home.id : opponent.id,
      awayClubId: round % 2 ? opponent.id : home.id,
    },
  });
}

type PlayerEffect = { fitnessSpent: number; injuryRounds: number; suspensionRounds: number };
const roundPlayerFields = {
  id: true, clubId: true, firstName: true, lastName: true, position: true, fitness: true, morale: true,
  overall: true, status: true, injuryRounds: true, suspensionRounds: true,
} satisfies Prisma.PlayerSelect;

export async function simulateRoundMatches(database: Prisma.TransactionClient, game: Game, season: Season, tactic: Tactic | null) {
  const round = season.currentRound + 1;
  const where = { gameId: game.id, round, status: "SCHEDULED", competition: { seasonId: season.id } } as const;
  const query = { where, select: { id: true, homeClubId: true, awayClubId: true, simulationSeed: true, competition: { select: { rules: true } } }, orderBy: { id: "asc" } } as const;
  let fixtures = await database.fixture.findMany(query);
  if (!fixtures.length && season.calendarStartRound === null) {
    await scheduleFriendly(database, game, season, round);
    fixtures = await database.fixture.findMany(query);
  }

  const players = await database.player.findMany({ where: { gameId: game.id, departureYear: null }, select: roundPlayerFields });
  const clubsWithPlayers = new Set(players.map((player) => player.clubId));
  const playingClubs = new Set(fixtures.flatMap((fixture) => [fixture.homeClubId, fixture.awayClubId]));
  const missingClubs = [...playingClubs].filter((clubId) => !clubsWithPlayers.has(clubId));
  const squads = missingClubs.flatMap((clubId) => buildRivalSquad(game.id, clubId, season.year)
    .map((player) => ({ ...player, shirtNumber: null })));
  const squadBatchSize = 1_000;
  for (let offset = 0; offset < squads.length; offset += squadBatchSize) {
    players.push(...await database.player.createManyAndReturn({ data: squads.slice(offset, offset + squadBatchSize), select: roundPlayerFields }));
  }

  const rosters = new Map<string, MatchPlayer[]>();
  for (const player of players) {
    const roster = rosters.get(player.clubId) ?? [];
    roster.push({
      id: player.id, name: `${player.firstName} ${player.lastName}`, position: player.position,
      fitness: player.fitness, morale: player.morale, overall: player.overall,
      available: player.status === "AVAILABLE" && player.injuryRounds === 0 && player.suspensionRounds === 0,
    });
    rosters.set(player.clubId, roster);
  }
  const formation = formations.find((option) => option === tactic?.formation);
  const saved = tactic && formation ? { ...tactic, formation } : undefined;
  const effects = new Map<string, PlayerEffect>();
  const playedAt = new Date();

  function effectFor(playerId: string) {
    const existing = effects.get(playerId);
    if (existing) return existing;
    const effect = { fitnessSpent: 0, injuryRounds: 0, suspensionRounds: 0 };
    effects.set(playerId, effect);
    return effect;
  }

  const updates = fixtures.map((fixture) => {
    const home = rosters.get(fixture.homeClubId) ?? [];
    const away = rosters.get(fixture.awayClubId) ?? [];
    const rules = fixture.competition.rules;
    const limit = rules && typeof rules === "object" && !Array.isArray(rules) ? rules.maxSubstitutions : undefined;
    const seed = fixture.simulationSeed ?? `${game.id}:${season.sequence}:${fixture.id}`;
    const match = simulateMatch({
      seed,
      maxSubstitutions: typeof limit === "number" && Number.isSafeInteger(limit) && limit >= 0 ? limit : defaultSubstitutions,
      home: selectLineup(home, away, fixture.homeClubId === game.managedClubId ? saved : undefined),
      away: selectLineup(away, home, fixture.awayClubId === game.managedClubId ? saved : undefined),
    });
    for (const { playerId, minutes } of match.participation) effectFor(playerId).fitnessSpent += Math.ceil(minutes / 15);
    const discipline = { home: 0, away: 0 };
    for (const event of match.events) {
      if (event.type === "INJURY") {
        const effect = effectFor(event.playerId);
        effect.injuryRounds = Math.max(effect.injuryRounds, event.injuryRounds);
      }
      if (event.type === "YELLOW_CARD") discipline[event.side] += 1;
      if (event.type === "RED_CARD") {
        discipline[event.side] += 3;
        effectFor(event.playerId).suspensionRounds = 1;
      }
    }
    return {
      id: fixture.id, home_score: match.statistics.home.goals, away_score: match.statistics.away.goals,
      seed, events: match.events, statistics: match.statistics, home_discipline: discipline.home, away_discipline: discipline.away,
    };
  });
  if (updates.length) {
    await database.$executeRaw`
      UPDATE fixtures AS f SET status = 'PLAYED', home_score = r.home_score, away_score = r.away_score,
        simulation_seed = r.seed, simulation_version = ${simulationVersion}, played_at = ${playedAt}, updated_at = ${playedAt},
        events = r.events, statistics = r.statistics, home_discipline = r.home_discipline, away_discipline = r.away_discipline
      FROM jsonb_to_recordset(${JSON.stringify(updates)}::jsonb) AS r(
        id text, home_score int, away_score int, seed text, events jsonb, statistics jsonb, home_discipline int, away_discipline int
      )
      WHERE f.id = r.id AND f.game_id = ${game.id} AND f.status = 'SCHEDULED'
    `;
  }

  const recovery = season.calendarStartRound === null ? 2 : 5;
  const health = players.flatMap((player) => {
    const effect = effects.get(player.id);
    const fitness = Math.max(0, Math.min(100, player.fitness + recovery - (effect?.fitnessSpent ?? 0)));
    const injuryRounds = Math.max(0, player.injuryRounds - 1, effect?.injuryRounds ?? 0);
    const servedSuspension = season.calendarStartRound === null || playingClubs.has(player.clubId);
    const suspensionRounds = Math.max(0, player.suspensionRounds - Number(servedSuspension), effect?.suspensionRounds ?? 0);
    const status = injuryRounds ? "INJURED" : suspensionRounds ? "SUSPENDED" : "AVAILABLE";
    if (fitness === player.fitness && status === player.status && injuryRounds === player.injuryRounds &&
        suspensionRounds === player.suspensionRounds) return [];
    return [{ id: player.id, fitness, injury_rounds: injuryRounds, suspension_rounds: suspensionRounds, status }];
  });
  if (health.length) {
    await database.$executeRaw`
      UPDATE players AS p SET fitness = r.fitness, injury_rounds = r.injury_rounds, suspension_rounds = r.suspension_rounds,
        status = r.status::"PlayerStatus", updated_at = ${playedAt}
      FROM jsonb_to_recordset(${JSON.stringify(health)}::jsonb) AS r(
        id text, fitness int, injury_rounds int, suspension_rounds int, status text
      )
      WHERE p.id = r.id AND p.game_id = ${game.id}
    `;
  }
  return fixtures.map((fixture) => fixture.id);
}
