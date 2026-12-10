import type { LeagueRules } from "../catalog/types";
import { seededRandom } from "../simulation/random";

export type PlayedScore = {
  homeClubId: string;
  awayClubId: string;
  homeScore: number;
  awayScore: number;
  homeDiscipline: number;
  awayDiscipline: number;
};

export type Standing = {
  clubId: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  discipline: number;
};

function totals(clubs: readonly string[], fixtures: readonly PlayedScore[], rules: LeagueRules) {
  const rows = new Map(clubs.map((clubId): [string, Standing] => [clubId, {
    clubId, played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, goalDifference: 0,
    points: 0, discipline: 0,
  }]));
  function update(row: Standing, goals: number, against: number, discipline: number) {
    row.played += 1;
    row.goalsFor += goals;
    row.goalsAgainst += against;
    row.goalDifference += goals - against;
    row.discipline += discipline;
    if (goals > against) { row.wins += 1; row.points += rules.pointsForWin; }
    else if (goals === against) { row.draws += 1; row.points += rules.pointsForDraw; }
    else row.losses += 1;
  }
  for (const fixture of fixtures) {
    const home = rows.get(fixture.homeClubId);
    const away = rows.get(fixture.awayClubId);
    if (home && away) {
      update(home, fixture.homeScore, fixture.awayScore, fixture.homeDiscipline);
      update(away, fixture.awayScore, fixture.homeScore, fixture.awayDiscipline);
    }
  }
  return rows;
}

export function orderStandings(rows: Standing[], fixtures: readonly PlayedScore[], rules: LeagueRules, seed: string) {
  let tied = [rows];
  for (const rule of ["points", ...rules.tiebreakers]) {
    tied = tied.flatMap((group) => {
      if (group.length <= 1) return [group];
      const headToHead = rule === "headToHead" ? totals(group.map(({ clubId }) => clubId), fixtures, rules) : undefined;
      function value(row: Standing) {
        switch (rule) {
          case "points": return row.points;
          case "wins": return row.wins;
          case "goalDifference": return row.goalDifference;
          case "goalsFor": return row.goalsFor;
          case "headToHead": return headToHead?.get(row.clubId)?.points ?? 0;
          case "fairPlay": return -row.discipline;
          case "deterministicDraw": return seededRandom(`${seed}:${row.clubId}`)();
          default: throw new Error(`Unknown tiebreaker ${rule}`);
        }
      }
      const buckets = new Map<number, Standing[]>();
      for (const row of group) {
        const score = value(row);
        const same = buckets.get(score) ?? [];
        same.push(row);
        buckets.set(score, same);
      }
      return [...buckets].sort(([a], [b]) => b - a).map(([, entries]) => entries);
    });
  }
  return tied.flatMap((group) => group.sort((a, b) => a.clubId < b.clubId ? -1 : a.clubId > b.clubId ? 1 : 0));
}

export function standings(clubs: readonly string[], fixtures: readonly PlayedScore[], rules: LeagueRules, seed: string) {
  return orderStandings([...totals(clubs, fixtures, rules).values()], fixtures, rules, seed);
}
