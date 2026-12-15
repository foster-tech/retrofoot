import type { TacticalInput } from "./tactics";

export const positionGroup = {
  GOALKEEPER: "GK",
  RIGHT_BACK: "DEF",
  LEFT_BACK: "DEF",
  CENTER_BACK: "DEF",
  DEFENSIVE_MIDFIELDER: "MID",
  MIDFIELDER: "MID",
  ATTACKING_MIDFIELDER: "MID",
  WINGER: "ATT",
  FORWARD: "ATT",
} as const;

export const formations = ["4-4-2", "4-3-3", "4-2-3-1", "3-5-2", "3-4-3", "5-3-2"] as const;
export type Formation = (typeof formations)[number];
type PositionGroup = (typeof positionGroup)[keyof typeof positionGroup];

const requirements = {
  "4-4-2": { GK: 1, DEF: 4, MID: 4, ATT: 2 },
  "4-3-3": { GK: 1, DEF: 4, MID: 3, ATT: 3 },
  "4-2-3-1": { GK: 1, DEF: 4, MID: 5, ATT: 1 },
  "3-5-2": { GK: 1, DEF: 3, MID: 5, ATT: 2 },
  "3-4-3": { GK: 1, DEF: 3, MID: 4, ATT: 3 },
  "5-3-2": { GK: 1, DEF: 5, MID: 3, ATT: 2 },
} satisfies Record<Formation, Record<PositionGroup, number>>;

const groups = ["GK", "DEF", "MID", "ATT"] as const;

export type MatchPlayer = {
  id: string;
  name: string;
  position: keyof typeof positionGroup;
  overall: number;
  fitness: number;
  morale: number;
  available: boolean;
};

export type Lineup = {
  formation: Formation;
  starters: MatchPlayer[];
  reserves: MatchPlayer[];
  tactic: TacticalInput;
};

export type SavedLineup = TacticalInput & {
  formation: Formation;
  starters: readonly string[];
  reserves: readonly string[];
};

export function fitsFormation(positions: readonly MatchPlayer["position"][], formation: Formation) {
  return groups.every((group) =>
    positions.filter((position) => positionGroup[position] === group).length === requirements[formation][group],
  );
}

export function fitsLiveFormation(positions: readonly MatchPlayer["position"][], formation: Formation) {
  return groups.every((group) =>
    positions.filter((position) => positionGroup[position] === group).length <= requirements[formation][group],
  );
}

export const matchRatingWeights = { overall: 0.78, fitness: 0.16, morale: 0.06 } as const;

export function matchRating(player: MatchPlayer) {
  return player.overall * matchRatingWeights.overall + player.fitness * matchRatingWeights.fitness +
    player.morale * matchRatingWeights.morale;
}

function strength(roster: readonly MatchPlayer[]) {
  const ratings = roster.filter((player) => player.available).map(matchRating).sort((a, b) => b - a);
  return ratings.slice(0, 11).reduce((total, rating) => total + rating, 0) / 11;
}

export function selectLineup(
  roster: readonly MatchPlayer[],
  opponent: readonly MatchPlayer[],
  saved?: SavedLineup,
): Lineup {
  const savedStarters = new Set(saved?.starters);
  const savedReserves = new Set(saved?.reserves);
  const available = roster.filter((player) => player.available).sort((a, b) =>
    Number(savedStarters.has(b.id)) - Number(savedStarters.has(a.id)) ||
    matchRating(b) - matchRating(a) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  const advantage = strength(roster) - strength(opponent);
  const preferred = saved?.formation ?? (advantage > 5 ? "4-3-3" : advantage < -5 ? "3-5-2" : "4-4-2");
  const options = formations.map((formation) => {
    const starters = groups.flatMap((group) => available
      .filter((player) => positionGroup[player.position] === group)
      .slice(0, requirements[formation][group]),
    );
    const score = starters.length * 10_000 + (formation === preferred ? 1_200 : 0) +
      starters.reduce((total, player) => total + matchRating(player), 0);
    return { formation, score, starters };
  });
  const { formation, starters } = options.sort((a, b) => b.score - a.score)[0];
  const starterIds = new Set(starters.map((player) => player.id));
  const reserves = available.filter((player) => !starterIds.has(player.id)).sort((a, b) =>
    Number(savedReserves.has(b.id)) - Number(savedReserves.has(a.id)),
  );
  const tactic: TacticalInput = saved
    ? { pressing: saved.pressing, style: saved.style, tempo: saved.tempo }
    : advantage > 5
      ? { pressing: 60, style: "ATTACKING", tempo: 60 }
      : advantage < -5
        ? { pressing: 40, style: "COUNTER_ATTACK", tempo: 55 }
        : { pressing: 50, style: "BALANCED", tempo: 50 };

  return { formation, starters, reserves: reserves.slice(0, 12), tactic };
}
