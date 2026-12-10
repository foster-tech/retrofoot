import { formations, selectLineup, type MatchPlayer } from "@/domain/simulation/lineups";
import { defaultSubstitutions, simulateMatch, simulationVersion } from "@/domain/simulation/match";
import { seededRandom } from "@/domain/simulation/random";
import { type Game, type Prisma, type Season, type Tactic } from "@/generated/prisma/client";
import { buildInitialSquad } from "@/features/squad/initial-squad";

import type { PlayedMatch } from "./round-types";

const friendlyRules = "friendlies-1";
const gameClubFields = { select: { id: true, name: true } } as const;
const resultFields = {
  id: true,
  events: true,
  statistics: true,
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
    competition: fixture.competition.name,
    events: fixture.events as PlayedMatch["events"],
    statistics: fixture.statistics as PlayedMatch["statistics"],
  }));
}

async function scheduleFriendly(database: Prisma.TransactionClient, game: Game, season: Season, round: number) {
  if (!game.managedClubId || await database.competition.count({
    where: { seasonId: season.id, rulesVersion: { not: friendlyRules } },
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
    },
  });
  const competition = await database.competition.upsert({
    where: { seasonId_type_name: { seasonId: season.id, type: "LEAGUE", name: "Amistosos" } },
    update: {},
    create: {
      gameId: game.id, seasonId: season.id, type: "LEAGUE", name: "Amistosos",
      rulesVersion: friendlyRules, rules: { maxSubstitutions: defaultSubstitutions },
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

export async function simulateRoundMatches(database: Prisma.TransactionClient, game: Game, season: Season, tactic: Tactic | null) {
  const round = season.currentRound + 1;
  const where = { gameId: game.id, round, status: "SCHEDULED", competition: { seasonId: season.id } } as const;
  const query = { where, include: { competition: { select: { rules: true } } }, orderBy: { id: "asc" } } as const;
  let fixtures = await database.fixture.findMany(query);
  if (!fixtures.length) {
    await scheduleFriendly(database, game, season, round);
    fixtures = await database.fixture.findMany(query);
  }

  const players = await database.player.findMany({ where: { gameId: game.id } });
  const clubsWithPlayers = new Set(players.map((player) => player.clubId));
  const missingClubs = new Set(fixtures.flatMap((fixture) => [fixture.homeClubId, fixture.awayClubId])
    .filter((clubId) => !clubsWithPlayers.has(clubId)));
  for (const clubId of missingClubs) {
    const random = seededRandom(clubId);
    const templates = buildInitialSquad(game.id, clubId);
    const offset = 1 + Math.floor(random() * (templates.length - 1));
    const strength = Math.floor(random() * 13) - 6;
    const generated = await database.player.createManyAndReturn({
      data: templates.map((player, index) => ({
        ...player,
        lastName: templates[(index + offset) % templates.length].lastName,
        overall: player.overall + strength + Math.floor(random() * 7) - 3,
      })),
    });
    players.push(...generated);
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

  for (const fixture of fixtures) {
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
    for (const event of match.events) {
      if (event.type === "INJURY") {
        const effect = effectFor(event.playerId);
        effect.injuryRounds = Math.max(effect.injuryRounds, event.injuryRounds);
      }
      if (event.type === "RED_CARD") effectFor(event.playerId).suspensionRounds = 1;
    }
    await database.fixture.update({
      where: { id: fixture.id },
      data: {
        status: "PLAYED", homeScore: match.statistics.home.goals, awayScore: match.statistics.away.goals,
        simulationSeed: seed, simulationVersion, playedAt, events: match.events, statistics: match.statistics,
      },
    });
  }

  for (const player of players) {
    const effect = effects.get(player.id);
    const fitness = Math.max(0, Math.min(100, player.fitness + 2 - (effect?.fitnessSpent ?? 0)));
    const injuryRounds = Math.max(0, player.injuryRounds - 1, effect?.injuryRounds ?? 0);
    const suspensionRounds = Math.max(0, player.suspensionRounds - 1, effect?.suspensionRounds ?? 0);
    const status = injuryRounds ? "INJURED" : suspensionRounds ? "SUSPENDED" : "AVAILABLE";
    if (fitness === player.fitness && status === player.status && injuryRounds === player.injuryRounds &&
        suspensionRounds === player.suspensionRounds) continue;
    await database.player.update({ where: { id: player.id }, data: { fitness, injuryRounds, suspensionRounds, status } });
  }
  return fixtures.map((fixture) => fixture.id);
}
