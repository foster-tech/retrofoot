import type { LeaguePhaseRules, SeasonRules } from "../catalog/types";
import { seededRandom } from "../simulation/random";

export type ScheduledMatch = {
  homeClubId: string;
  awayClubId: string;
  round: number;
  phase: number;
  groupNumber?: number;
  tieNumber?: number;
};

function leagueRoundCount(phase: LeaguePhaseRules) {
  if (phase.format === "KNOCKOUT") return phase.legs;
  const teams = phase.clubsPerGroup ?? phase.participants;
  return (teams - 1 + teams % 2) * phase.legs;
}

export function seasonDates(rules: SeasonRules, start: number) {
  const leagueDays = Math.max(...Object.values(rules.leagues).map((league) =>
    league.phases.reduce((total, phase) => total + leagueRoundCount(phase), 0),
  ));
  const cupDays = rules.cup.legsByPhase.reduce<number>((total, legs) => total + legs, 0);
  const league: number[] = [];
  const cup: number[] = [];
  const gap = Math.ceil(leagueDays / cupDays);
  let round = start;
  for (let day = 1; day <= leagueDays; day += 1) {
    league.push(round++);
    if (day % gap === 0 && cup.length < cupDays) cup.push(round++);
  }
  while (cup.length < cupDays) cup.push(round++);
  return { league, cup, finalRound: round - 1 };
}

export function phaseDates(phases: readonly LeaguePhaseRules[], dates: readonly number[]) {
  let start = 0;
  return phases.map((phase) => {
    const end = start + leagueRoundCount(phase);
    const weeks = dates.slice(start, end);
    start = end;
    return weeks;
  });
}

export function cupPhaseDates(legsByPhase: readonly number[], dates: readonly number[]) {
  let start = 0;
  return legsByPhase.map((legs) => {
    const weeks = dates.slice(start, start + legs);
    start += legs;
    return weeks;
  });
}

export function snakeGroups(seeds: readonly string[], count: number) {
  const groups: string[][] = Array.from({ length: count }, () => []);
  seeds.forEach((club, index) => {
    const position = index % count;
    const reversed = Math.floor(index / count) % 2 === 1;
    groups[reversed ? count - 1 - position : position].push(club);
  });
  return groups;
}

export function roundRobin(groups: readonly string[][], dates: readonly number[], phase: number, legs: number) {
  return groups.flatMap((teams, groupIndex) => {
    const rotation: (string | null)[] = [...teams];
    if (teams.length % 2) rotation.push(null);
    const result: ScheduledMatch[] = [];
    const turnDays = rotation.length - 1;
    for (let day = 0; day < turnDays; day += 1) {
      for (let pair = 0; pair < rotation.length / 2; pair += 1) {
        const a = rotation[pair];
        const b = rotation[rotation.length - 1 - pair];
        if (!a || !b) continue;
        const [homeClubId, awayClubId] = (pair === 0 ? day : pair) % 2 ? [b, a] : [a, b];
        const match = { homeClubId, awayClubId, phase, groupNumber: groupIndex + 1 };
        result.push({ ...match, round: dates[day] });
        if (legs === 2) result.push({ ...match, homeClubId: awayClubId, awayClubId: homeClubId, round: dates[day + turnDays] });
      }
      const moved = rotation.pop();
      if (moved !== undefined) rotation.splice(1, 0, moved);
    }
    return result;
  });
}

export function knockout(seeds: readonly string[], dates: readonly number[], phase: number) {
  const matches: ScheduledMatch[] = [];
  for (let index = 0; index < seeds.length; index += 2) {
    const first = seeds[index];
    const second = seeds[index + 1];
    const tieNumber = index / 2 + 1;
    if (!second || first === second) throw new Error("Invalid knockout pairing");
    matches.push({ homeClubId: second, awayClubId: first, round: dates[0], phase, tieNumber });
    if (dates.length === 2) matches.push({ homeClubId: first, awayClubId: second, round: dates[1], phase, tieNumber });
  }
  return matches;
}

export function drawCup(seeds: readonly string[], seed: string) {
  const random = seededRandom(seed);
  function shuffle(teams: string[]) {
    for (let index = teams.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(random() * (index + 1));
      [teams[index], teams[swap]] = [teams[swap], teams[index]];
    }
    return teams;
  }
  const middle = seeds.length / 2;
  const top = shuffle(seeds.slice(0, middle));
  const bottom = shuffle(seeds.slice(middle));
  return top.flatMap((team, index) => [team, bottom[index]]);
}
