type Side = "home" | "away";

export type AwardFixture = {
  homeClubId: string;
  awayClubId: string;
  homeScore: number | null;
  awayScore: number | null;
  status: string;
  events: unknown;
  statistics: unknown;
};

export type AwardGoalkeeper = {
  id: string;
  name: string;
  clubId: string;
  overall: number;
};

export type ScorerRanking = {
  playerId: string;
  playerName: string;
  clubId: string;
  goals: number;
};

export type GoalkeeperRanking = {
  playerId: string;
  playerName: string;
  clubId: string;
  appearances: number;
  goalsAgainst: number;
};

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function goalkeeperId(statistics: unknown, side: Side) {
  const team = record(record(statistics)?.[side]);
  return typeof team?.goalkeeperId === "string" ? team.goalkeeperId : null;
}

function dominantClub(clubs: Map<string, number>) {
  return [...clubs].sort(([firstId, first], [secondId, second]) => second - first || firstId.localeCompare(secondId))[0]?.[0] ?? "";
}

export function individualRankings(fixtures: AwardFixture[], goalkeepers: AwardGoalkeeper[]) {
  const goalkeeperById = new Map(goalkeepers.map((player) => [player.id, player]));
  const fallbackByClub = new Map<string, AwardGoalkeeper>();
  for (const player of [...goalkeepers].sort((first, second) => second.overall - first.overall || first.id.localeCompare(second.id))) {
    if (!fallbackByClub.has(player.clubId)) fallbackByClub.set(player.clubId, player);
  }

  const scorers = new Map<string, { name: string; goals: number; clubs: Map<string, number> }>();
  const keepers = new Map<string, { name: string; appearances: number; goalsAgainst: number; clubs: Map<string, number> }>();
  const clubAppearances = new Map<string, number>();

  for (const fixture of fixtures) {
    if (fixture.status !== "PLAYED" || fixture.homeScore === null || fixture.awayScore === null) continue;
    for (const side of ["home", "away"] as const) {
      const clubId = side === "home" ? fixture.homeClubId : fixture.awayClubId;
      const conceded = side === "home" ? fixture.awayScore : fixture.homeScore;
      clubAppearances.set(clubId, (clubAppearances.get(clubId) ?? 0) + 1);
      const id = goalkeeperId(fixture.statistics, side) ?? fallbackByClub.get(clubId)?.id;
      if (!id) continue;
      const player = goalkeeperById.get(id);
      const entry = keepers.get(id) ?? {
        name: player?.name ?? "Goleiro", appearances: 0, goalsAgainst: 0, clubs: new Map<string, number>(),
      };
      entry.appearances += 1;
      entry.goalsAgainst += conceded;
      entry.clubs.set(clubId, (entry.clubs.get(clubId) ?? 0) + 1);
      keepers.set(id, entry);
    }

    if (!Array.isArray(fixture.events)) continue;
    for (const value of fixture.events) {
      const event = record(value);
      if (event?.type !== "GOAL" || typeof event.playerId !== "string" ||
          (event.side !== "home" && event.side !== "away")) continue;
      const clubId = event.side === "home" ? fixture.homeClubId : fixture.awayClubId;
      const entry = scorers.get(event.playerId) ?? {
        name: typeof event.playerName === "string" ? event.playerName : "Jogador",
        goals: 0,
        clubs: new Map<string, number>(),
      };
      entry.goals += 1;
      entry.clubs.set(clubId, (entry.clubs.get(clubId) ?? 0) + 1);
      scorers.set(event.playerId, entry);
    }
  }

  const scorerRanking: ScorerRanking[] = [...scorers].map(([playerId, entry]) => ({
    playerId, playerName: entry.name, clubId: dominantClub(entry.clubs), goals: entry.goals,
  })).sort((first, second) => second.goals - first.goals ||
    first.playerName.localeCompare(second.playerName, "pt-BR") || first.playerId.localeCompare(second.playerId));

  const minimumAppearances = Math.max(1, Math.ceil(Math.max(0, ...clubAppearances.values()) / 2));
  const goalkeeperRanking: GoalkeeperRanking[] = [...keepers].flatMap(([playerId, entry]) =>
    entry.appearances < minimumAppearances ? [] : [{
      playerId, playerName: entry.name, clubId: dominantClub(entry.clubs),
      appearances: entry.appearances, goalsAgainst: entry.goalsAgainst,
    }],
  ).sort((first, second) => first.goalsAgainst * second.appearances - second.goalsAgainst * first.appearances ||
    first.goalsAgainst - second.goalsAgainst || second.appearances - first.appearances ||
    first.playerName.localeCompare(second.playerName, "pt-BR") || first.playerId.localeCompare(second.playerId));

  return { scorers: scorerRanking, goalkeepers: goalkeeperRanking, minimumGoalkeeperAppearances: minimumAppearances };
}
