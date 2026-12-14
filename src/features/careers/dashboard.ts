import { rulesForCatalog } from "@/domain/catalog";
import { startingBudgets } from "@/domain/management/rules";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { phaseFixtureFields, phaseTables } from "@/features/competitions/progress";

export async function readCareerContext(database: PrismaClient, userId: string, gameId: string) {
  const game = await database.game.findFirst({
    where: { id: gameId, userId },
    select: {
      id: true, name: true, managedClubId: true, catalogVersion: true,
      seasons: { where: { status: "ACTIVE" }, orderBy: { sequence: "desc" }, take: 1, select: { id: true, year: true, currentRound: true, calendarStartRound: true } },
    },
  });
  const season = game?.seasons[0];
  if (!game || !season) return null;
  const club = game.managedClubId ? await database.gameClub.findUnique({
    where: { gameId_id: { gameId, id: game.managedClubId } },
    select: { id: true, name: true, shortName: true, currentDivision: true, budgetCents: true, wageArrearsCents: true },
  }) : null;
  return { id: game.id, name: game.name, catalogVersion: game.catalogVersion, season, club };
}

export type CareerContext = NonNullable<Awaited<ReturnType<typeof readCareerContext>>>;

const fixtureFields = {
  id: true, round: true, phase: true, groupNumber: true, playedAt: true, homeScore: true, awayScore: true,
  homeClub: { select: { id: true, name: true, shortName: true } },
  awayClub: { select: { id: true, name: true, shortName: true } },
  competition: { select: { id: true, name: true, division: true, season: { select: { year: true } } } },
} as const;

type PhaseFixture = Prisma.FixtureGetPayload<{ select: typeof phaseFixtureFields }>;
type TablePosition = { rank: number; points: number; played: number; group: number | null };

function tablePosition(tables: ReturnType<typeof phaseTables>, clubId: string): TablePosition | null {
  const table = tables.find(({ rows }) => rows.some((row) => row.clubId === clubId));
  const index = table?.rows.findIndex((row) => row.clubId === clubId) ?? -1;
  const row = table?.rows[index];
  return row && row.played > 0
    ? { rank: index + 1, points: row.points, played: row.played, group: tables.length > 1 ? table?.number ?? null : null }
    : null;
}

export async function readCareerDashboard(database: PrismaClient, career: CareerContext) {
  const { id: gameId, season, club } = career;
  if (!club) return null;
  const rules = rulesForCatalog(career.catalogVersion);
  const clubId = club.id;
  const involved = { gameId, OR: [{ homeClubId: clubId }, { awayClubId: clubId }] };
  const [next, last, league, transfer, move, opening] = await Promise.all([
    database.fixture.findFirst({
      where: { ...involved, competition: { seasonId: season.id }, status: "SCHEDULED", round: { gt: season.currentRound } },
      orderBy: [{ round: "asc" }, { id: "asc" }], select: fixtureFields,
    }),
    database.fixture.findFirst({ where: { ...involved, status: "PLAYED" }, orderBy: [{ playedAt: "desc" }, { round: "desc" }], select: fixtureFields }),
    database.competition.findFirst({
      where: { gameId, seasonId: season.id, division: club.currentDivision, rulesVersion: rules.version, entries: { some: { clubId } } },
      select: { id: true, name: true },
    }),
    database.transferDeal.findFirst({
      where: { gameId, accepted: true, OR: [{ buyerId: clubId }, { sellerId: clubId }] }, orderBy: { createdAt: "desc" },
      select: { id: true, buyerId: true, year: true, round: true, createdAt: true, player: { select: { firstName: true, lastName: true } } },
    }),
    database.coachMove.findFirst({
      where: { gameId, clubId, kind: { not: "STARTED" } }, orderBy: { createdAt: "desc" },
      select: { id: true, year: true, round: true, createdAt: true },
    }),
    database.clubLedger.findUnique({ where: { gameId_clubId_sourceKey: { gameId, clubId, sourceKey: "opening" } }, select: { id: true } }),
  ]);

  const emptyFixtures = Promise.resolve<PhaseFixture[]>([]);
  const leagueFixturesRequest: Promise<PhaseFixture[]> = league
    ? database.fixture.findMany({ where: { competitionId: league.id, groupNumber: { not: null } }, select: phaseFixtureFields })
    : emptyFixtures;
  const nextHasTable = Boolean(next?.competition.division && next.groupNumber !== null);
  const nextFixturesRequest: Promise<PhaseFixture[]> = nextHasTable
    ? next?.competition.id === league?.id ? leagueFixturesRequest : database.fixture.findMany({
      where: { competitionId: next?.competition.id, groupNumber: { not: null } }, select: phaseFixtureFields,
    })
    : emptyFixtures;
  const [leagueFixtures, nextFixtures] = await Promise.all([leagueFixturesRequest, nextFixturesRequest]);

  let position: TablePosition | null = null;
  if (league) {
    const relevantPhase = leagueFixtures.reduce((phase, fixture) =>
      fixture.homeClubId === clubId || fixture.awayClubId === clubId ? Math.max(phase, fixture.phase ?? -1) : phase, -1);
    const tables = phaseTables(leagueFixtures.filter(({ phase }) => phase === relevantPhase), rules.leagues[club.currentDivision], league.id);
    position = tablePosition(tables, clubId);
  }

  let nextPositions: { home: TablePosition | null; away: TablePosition | null } | null = null;
  if (next?.competition.division && next.groupNumber !== null) {
    const tables = phaseTables(
      nextFixtures.filter(({ phase }) => phase === next.phase),
      rules.leagues[next.competition.division],
      next.competition.id,
    );
    const candidate = {
      home: tablePosition(tables, next.homeClub.id),
      away: tablePosition(tables, next.awayClub.id),
    };
    if (candidate.home || candidate.away) nextPositions = candidate;
  }

  const news = [
    ...(last ? [{
      id: last.id, when: last.playedAt?.getTime() ?? 0, year: last.competition.season.year, round: last.round,
      category: "Resultado", detail: `${last.homeClub.shortName} ${last.homeScore} × ${last.awayScore} ${last.awayClub.shortName}`,
    }] : []),
    ...(transfer ? [{
      id: transfer.id, when: transfer.createdAt.getTime(), year: transfer.year, round: transfer.round,
      category: transfer.buyerId === clubId ? "Contratação" : "Venda", detail: `${transfer.player.firstName} ${transfer.player.lastName}`,
    }] : []),
    ...(move ? [{ id: move.id, when: move.createdAt.getTime(), year: move.year, round: move.round, category: "Novo clube", detail: club.name }] : []),
  ].sort((a, b) => b.when - a.when);

  return {
    next, nextPositions, position, league: league?.name ?? `Série ${club.currentDivision}`, news,
    balance: club.budgetCents || (opening ? 0n : startingBudgets[club.currentDivision]),
    openingRecorded: Boolean(opening), arrears: club.wageArrearsCents,
  };
}
