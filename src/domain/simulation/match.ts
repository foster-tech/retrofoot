import { type Lineup, type MatchPlayer, matchRating, positionGroup } from "./lineups";
import { chanceCreationFactor, homePossessionShare, possessionControl } from "./possession";
import { seededRandom } from "./random";
import { tacticalModifiers } from "./tactics";

export const matchMinutes = 90;
export const simulationVersion = 3;
export const defaultSubstitutions = 5;

type Side = "home" | "away";
type EventDetails = { minute: number; side: Side; playerId: string; playerName: string };
export type MatchEvent = EventDetails & (
  | { type: "GOAL" | "YELLOW_CARD" | "RED_CARD" }
  | { type: "PENALTY"; scored: boolean }
  | { type: "INJURY"; injuryRounds: number }
  | { type: "SUBSTITUTION"; replacedPlayerId: string; replacedPlayerName: string }
);

type TeamStatistics = {
  goals: number;
  shots: number;
  onTarget: number;
  possession?: number;
  substitutions: number;
  goalkeeperId?: string;
};
export type MatchStatistics = Record<Side, TeamStatistics> & {
  possessionTimeline?: number[];
};

type ActivePlayer = { player: MatchPlayer; enteredAt: number };

function teamState(lineup: Lineup, side: Side) {
  const active = new Map(lineup.starters.map((player) => [player.id, { player, enteredAt: 0 }]));
  return {
    active,
    reserves: [...lineup.reserves],
    booked: new Set<string>(),
    tactic: lineup.tactic,
    modifiers: tacticalModifiers(lineup.tactic),
    stats: {
      goals: 0, shots: 0, onTarget: 0, possession: 0, substitutions: 0,
      goalkeeperId: lineup.starters.find((player) => player.position === "GOALKEEPER")?.id,
    },
    side,
  };
}

type TeamState = ReturnType<typeof teamState>;

function clamp(number: number, min: number, max: number) {
  return Math.min(max, Math.max(min, number));
}

function effectiveRating({ player, enteredAt }: ActivePlayer, team: TeamState, minute: number) {
  return Math.max(0, matchRating(player) - (minute - enteredAt) * (0.06 + team.modifiers.fatigue * 0.006));
}

function ratings(team: TeamState, minute: number) {
  let attack = 0;
  let defense = 0;
  for (const entry of team.active.values()) {
    const group = positionGroup[entry.player.position];
    const rating = effectiveRating(entry, team, minute);
    attack += rating * { GK: 0, DEF: 0.45, MID: 1, ATT: 1.65 }[group];
    defense += rating * { GK: 2.1, DEF: 1.25, MID: 0.65, ATT: 0.35 }[group];
  }
  return {
    attack: attack / 9 + team.modifiers.attack + (team.side === "home" ? 4 : 0),
    defense: defense / 10 + team.modifiers.defense,
  };
}

function control(team: TeamState, minute: number) {
  return possessionControl([...team.active.values()].map((entry) => ({
    position: entry.player.position,
    rating: effectiveRating(entry, team, minute),
  })), team.tactic, team.side === "home");
}

export function simulateMatch(input: { seed: string; home: Lineup; away: Lineup; maxSubstitutions: number }) {
  const random = seededRandom(input.seed);
  const home = teamState(input.home, "home");
  const away = teamState(input.away, "away");
  const events: MatchEvent[] = [];
  const minutesPlayed = new Map<string, number>();
  const possessionTimeline = [0];

  function logEvent(team: TeamState, minute: number, player: MatchPlayer): EventDetails {
    return { side: team.side, minute, playerId: player.id, playerName: player.name };
  }

  function leavePitch(team: TeamState, minute: number, entry: ActivePlayer) {
    team.active.delete(entry.player.id);
    minutesPlayed.set(entry.player.id, minute - 1 - entry.enteredAt);
  }

  function substitute(team: TeamState, minute: number, entry: ActivePlayer) {
    if (team.stats.substitutions >= input.maxSubstitutions) return;
    const position = positionGroup[entry.player.position];
    const index = team.reserves.findIndex((player) => positionGroup[player.position] === position);
    if (index === -1) return;
    const [replacement] = team.reserves.splice(index, 1);
    if (team.active.has(entry.player.id)) leavePitch(team, minute, entry);
    team.active.set(replacement.id, { player: replacement, enteredAt: minute - 1 });
    team.stats.substitutions += 1;
    events.push({
      ...logEvent(team, minute, replacement), type: "SUBSTITUTION",
      replacedPlayerId: entry.player.id, replacedPlayerName: entry.player.name,
    });
  }

  function handleIncidents(team: TeamState, minute: number) {
    const active = [...team.active.values()];
    if (active.length === 0) return;
    const candidate = active[Math.floor(random() * active.length)];
    const detail = logEvent(team, minute, candidate.player);
    if (random() < 0.022 + team.modifiers.fatigue * 0.001) {
      if (team.booked.has(candidate.player.id) || random() < 0.018) {
        events.push({ ...detail, type: "RED_CARD" });
        leavePitch(team, minute, candidate);
      } else {
        team.booked.add(candidate.player.id);
        events.push({ ...detail, type: "YELLOW_CARD" });
      }
    }
    if (team.active.has(candidate.player.id) && random() < 0.002 + (100 - candidate.player.fitness) * 0.00008) {
      events.push({ ...detail, type: "INJURY", injuryRounds: random() < 0.8 ? 1 : 2 });
      leavePitch(team, minute, candidate);
      substitute(team, minute, candidate);
    }
    if (minute === 60 || minute === 72 || minute === 82) {
      const tired = [...team.active.values()]
        .filter((entry) => minute - entry.enteredAt >= 55 && entry.player.position !== "GOALKEEPER")
        .sort((a, b) => effectiveRating(a, team, minute) - effectiveRating(b, team, minute))
        .find((entry) => team.reserves.some((player) =>
          positionGroup[player.position] === positionGroup[entry.player.position],
        ));
      if (tired) substitute(team, minute, tired);
    }
  }

  function attempt(team: TeamState, minute: number, advantage: number, creationFactor: number) {
    const chance = clamp(clamp(0.122 + advantage * 0.0018, 0.025, 0.26) * creationFactor, 0.015, 0.32);
    if (!team.active.size || random() >= chance) return;
    team.stats.shots += 1;
    if (random() >= clamp(0.38 + advantage * 0.0025, 0.15, 0.62)) return;
    team.stats.onTarget += 1;
    if (random() >= clamp(0.29 + advantage * 0.0025, 0.12, 0.54)) return;
    const active = [...team.active.values()].map(({ player }) => player);
    const forwards = active.filter((player) => positionGroup[player.position] === "ATT");
    const candidates = forwards.length && random() < 0.65 ? forwards : active;
    const scorer = candidates[Math.floor(random() * candidates.length)];
    team.stats.goals += 1;
    events.push({ ...logEvent(team, minute, scorer), type: "GOAL" });
  }

  function attemptPenalty(team: TeamState, minute: number) {
    if (!team.active.size || random() >= 0.0013) return;
    const active = [...team.active.values()].map(({ player }) => player);
    const forwards = active.filter((player) => positionGroup[player.position] === "ATT");
    const candidates = forwards.length ? forwards : active;
    const taker = candidates[Math.floor(random() * candidates.length)];
    const scored = random() < 0.76;
    const detail = logEvent(team, minute, taker);
    team.stats.shots += 1;
    if (scored) {
      team.stats.onTarget += 1;
      team.stats.goals += 1;
    }
    events.push({ ...detail, type: "PENALTY", scored });
    if (scored) events.push({ ...detail, type: "GOAL" });
  }

  for (let minute = 1; minute <= matchMinutes; minute += 1) {
    handleIncidents(home, minute);
    handleIncidents(away, minute);
    attemptPenalty(home, minute);
    attemptPenalty(away, minute);
    const homeRatings = ratings(home, minute);
    const awayRatings = ratings(away, minute);
    const homePossession = homePossessionShare(control(home, minute), control(away, minute));
    home.stats.possession += homePossession;
    away.stats.possession += 1 - homePossession;
    possessionTimeline[minute] = home.stats.possession;
    attempt(
      home,
      minute,
      homeRatings.attack - awayRatings.defense,
      chanceCreationFactor(homePossession, home.tactic),
    );
    attempt(
      away,
      minute,
      awayRatings.attack - homeRatings.defense,
      chanceCreationFactor(1 - homePossession, away.tactic),
    );
  }
  for (const team of [home, away]) {
    for (const { player, enteredAt } of team.active.values()) minutesPlayed.set(player.id, matchMinutes - enteredAt);
  }

  return {
    events,
    participation: Array.from(minutesPlayed, ([playerId, minutes]) => ({ playerId, minutes })),
    statistics: { home: home.stats, away: away.stats, possessionTimeline } satisfies MatchStatistics,
  };
}
