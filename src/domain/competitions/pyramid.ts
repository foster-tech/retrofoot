import { DIVISIONS, type DivisionCode, type SeasonRules } from "../catalog/types";

export type DivisionMembers = Record<DivisionCode, string[]>;
export type LeagueOutcome = { ranking: string[]; promoted: string[]; relegated: string[]; champion: string | null };

export function nextDivisions(rules: SeasonRules, outcomes: Record<DivisionCode, LeagueOutcome>, entrants: string[]) {
  const next: DivisionMembers = { A: [], B: [], C: [], D: [] };
  DIVISIONS.forEach((division, index) => {
    const { ranking, promoted, relegated } = outcomes[division];
    const league = rules.leagues[division];
    if (ranking.length !== league.participants || promoted.length !== league.promotionSlots ||
        relegated.length !== league.relegationSlots) throw new Error(`Incomplete outcome for division ${division}`);
    for (const club of ranking) {
      const target = promoted.includes(club) ? DIVISIONS[index - 1]
        : relegated.includes(club) ? DIVISIONS[index + 1] : division;
      if (target) next[target].push(club);
    }
  });
  next.D.push(...entrants);
  const all = DIVISIONS.flatMap((division) => next[division]);
  if (new Set(all).size !== all.length || DIVISIONS.some((division) => next[division].length !== rules.leagues[division].participants)) {
    throw new Error("Invalid composition for the next season");
  }
  return next;
}
