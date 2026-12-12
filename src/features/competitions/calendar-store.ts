import { rulesForCatalog } from "@/domain/catalog";
import { DIVISIONS, type SeasonRules } from "@/domain/catalog/types";
import { cupPhaseDates, drawCup, knockout, phaseDates, roundRobin, seasonDates, snakeGroups, type ScheduledMatch } from "@/domain/competitions/calendar";
import { nextDivisions, type DivisionMembers, type LeagueOutcome } from "@/domain/competitions/pyramid";
import { initialStadiumCapacity } from "@/domain/management/rules";
import { defaultSubstitutions } from "@/domain/simulation/match";
import type { Game, Prisma, Season } from "@/generated/prisma/client";

export const friendlyRulesVersion = "friendlies-1";

export function persistSchedule(database: Prisma.TransactionClient, gameId: string, competitionId: string, schedule: ScheduledMatch[]) {
  return database.fixture.createMany({ data: schedule.map((fixture) => ({ ...fixture, gameId, competitionId })) });
}

async function installCalendar(database: Prisma.TransactionClient, season: Season, members: DivisionMembers, rules: SeasonRules) {
  const { gameId } = season;
  const calendarStartRound = season.currentRound + 1;
  const dates = seasonDates(rules, calendarStartRound);
  const cupSeeds = DIVISIONS.flatMap((division) => members[division].slice(0, rules.cup.qualificationSlots[division]));
  const competitions = await database.competition.createManyAndReturn({
    data: [
      ...DIVISIONS.map((division) => ({
        gameId, seasonId: season.id, type: "LEAGUE" as const, division, name: `Série ${division}`,
        rulesVersion: rules.version, rules: { maxSubstitutions: defaultSubstitutions },
      })),
      {
        gameId, seasonId: season.id, type: "CUP", name: "Copa do Brasil", rulesVersion: rules.version,
        rules: { maxSubstitutions: defaultSubstitutions, externalSlots: rules.cup.qualificationSlots.D },
      },
    ],
  });
  await database.competitionClub.createMany({
    data: competitions.flatMap((competition) =>
      (competition.division ? members[competition.division] : cupSeeds).map((clubId, index) => ({
        gameId, clubId, competitionId: competition.id, seed: index + 1,
      })),
    ),
  });
  // League and cup use disjoint dates, so a club cannot be scheduled twice on the same day.
  await database.fixture.createMany({ data: competitions.flatMap((competition) => {
    let schedule: ScheduledMatch[];
    if (competition.division) {
      const { phases } = rules.leagues[competition.division];
      const groups = snakeGroups(members[competition.division], phases[0].groups ?? 1);
      schedule = roundRobin(groups, phaseDates(phases, dates.league)[0], 0, phases[0].legs);
    } else {
      const bracket = drawCup(cupSeeds, `${gameId}:${season.sequence}:cup`);
      schedule = knockout(bracket, cupPhaseDates(rules.cup.legsByPhase, dates.cup)[0], 0);
    }
    return schedule.map((fixture) => ({ ...fixture, gameId, competitionId: competition.id }));
  }) });
  return database.season.update({ where: { id: season.id }, data: { calendarStartRound } });
}

export async function ensureSeasonCalendar(database: Prisma.TransactionClient, season: Season, catalogVersion: string) {
  if (season.calendarStartRound !== null || await database.competition.count({
    where: { seasonId: season.id, rulesVersion: { not: friendlyRulesVersion } },
  })) return season;
  const rules = rulesForCatalog(catalogVersion);
  const catalog = await database.clubSeason.findMany({
    where: { year: season.year, catalogVersion, reserve: false }, include: { club: true }, orderBy: { ranking: "asc" },
  });
  if (DIVISIONS.some((division) => catalog.filter((entry) => entry.division === division).length !== rules.leagues[division].participants)) {
    return season;
  }
  await database.gameClub.createMany({
    data: catalog.map(({ club, division }) => ({
      gameId: season.gameId, clubId: club.id, name: club.name, shortName: club.shortName, currentDivision: division,
      stadiumCapacity: initialStadiumCapacity[division],
    })),
    skipDuplicates: true,
  });
  const clubs = await database.gameClub.findMany({ where: { gameId: season.gameId }, select: { id: true, clubId: true } });
  const gameIds = new Map(clubs.map((club) => [club.clubId, club.id]));
  const members: DivisionMembers = { A: [], B: [], C: [], D: [] };
  for (const entry of catalog) {
    const clubId = gameIds.get(entry.clubId);
    if (!clubId) throw new Error("Catalog club missing from career");
    members[entry.division].push(clubId);
  }
  return installCalendar(database, season, members, rules);
}

const regionalCandidates = [
  ["atletico-do-mirante", "Atlético do Mirante", "Mirante"],
  ["uniao-da-enseada", "União da Enseada", "Enseada"],
  ["esporte-salgueiral", "Esporte Salgueiral", "Salgueiral"],
  ["gremio-das-cascatas", "Grêmio das Cascatas", "Cascatas"],
] as const;

export async function startNextSeason(
  database: Prisma.TransactionClient,
  game: Game,
  season: Season,
  outcomes: Record<keyof DivisionMembers, LeagueOutcome>,
) {
  const rules = rulesForCatalog(game.catalogVersion);
  const activeClubs = DIVISIONS.flatMap((division) => outcomes[division].ranking);
  const count = rules.leagues.D.relegationSlots;
  const eligible = await database.gameClub.findMany({
    where: { gameId: game.id, currentDivision: "D", id: { notIn: activeClubs } },
    select: { id: true }, orderBy: [{ name: "asc" }, { id: "asc" }], take: count,
  });
  const entrants = eligible.map(({ id }) => id);
  if (entrants.length < count) {
    const reserves = await database.clubSeason.findMany({
      where: { year: rules.year, catalogVersion: game.catalogVersion, reserve: true },
      select: { club: { select: { id: true, name: true, shortName: true } } },
      orderBy: { ranking: "asc" },
    });
    const candidates = reserves.map(({ club }) => club);
    if (!candidates.length) {
      for (const [slug, name, shortName] of regionalCandidates) {
        await database.club.createMany({ data: { slug, name, shortName }, skipDuplicates: true });
        candidates.push(await database.club.findUniqueOrThrow({ where: { slug }, select: { id: true, name: true, shortName: true } }));
      }
    }
    for (const club of candidates) {
      if (entrants.length >= count) break;
      const choice = await database.gameClub.upsert({
        where: { gameId_clubId: { gameId: game.id, clubId: club.id } }, update: {},
        create: {
          gameId: game.id, clubId: club.id, name: club.name, shortName: club.shortName, currentDivision: "D",
          stadiumCapacity: initialStadiumCapacity.D,
        },
      });
      if (!activeClubs.includes(choice.id) && !entrants.includes(choice.id)) entrants.push(choice.id);
    }
  }
  const nextMembers = nextDivisions(rules, outcomes, entrants);
  for (const division of DIVISIONS) {
    await database.gameClub.updateMany({
      where: { gameId: game.id, id: { in: nextMembers[division] } }, data: { currentDivision: division },
    });
  }
  const lostClub = game.managedClubId !== null && outcomes.D.relegated.includes(game.managedClubId);
  const managedClubId = lostClub ? entrants[0] : game.managedClubId;
  await database.season.update({ where: { id: season.id }, data: { status: "FINISHED" } });
  const next = await database.season.create({
    data: { gameId: game.id, year: season.year + 1, sequence: season.sequence + 1, status: "ACTIVE" },
  });
  return { season: await installCalendar(database, next, nextMembers, rules), managedClubId };
}
