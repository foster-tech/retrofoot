import type { TacticalInput } from "./tactics";
import { tacticalModifiers } from "./tactics";
import {
  fitsLiveFormation,
  formations,
  type Formation,
  type Lineup,
  type MatchPlayer,
  matchRating,
  matchRatingWeights,
  positionGroup,
} from "./lineups";
import { chanceCreationFactor, homePossessionShare, possessionControl } from "./possession";
import { seededRandom } from "./random";
import { matchMinutes, type MatchEvent, type MatchStatistics } from "./match";

export type MatchSide = "home" | "away";

type ActivePlayer = { player: MatchPlayer; enteredAt: number };

export type LiveTeamState = {
  active: ActivePlayer[];
  reserves: MatchPlayer[];
  booked: string[];
  formation?: Formation;
  tactic: TacticalInput;
  statistics: MatchStatistics[MatchSide];
};

export type LivePause = {
  kind: "HALFTIME" | "INJURY" | "RED_CARD" | "PENALTY";
  message: string;
  minute: number;
  side?: MatchSide;
  playerId?: string;
  playerName?: string;
};

export type LiveMatchState = {
  minute: number;
  halftimeCompleted: boolean;
  home: LiveTeamState;
  away: LiveTeamState;
  possessionTimeline?: number[];
  events: MatchEvent[];
  participation: Record<string, number>;
  pause: LivePause | null;
};

export class LiveMatchRuleError extends Error {}

function createTeam(lineup: Lineup): LiveTeamState {
  const goalkeeperId = lineup.starters.find((player) => player.position === "GOALKEEPER")?.id;
  return {
    active: lineup.starters.map((player) => ({ player, enteredAt: 0 })),
    reserves: [...lineup.reserves],
    booked: [],
    formation: lineup.formation,
    tactic: { ...lineup.tactic },
    statistics: {
      goals: 0, shots: 0, onTarget: 0, possession: 0, substitutions: 0,
      ...(goalkeeperId ? { goalkeeperId } : {}),
    },
  };
}

export function createLiveMatch(home: Lineup, away: Lineup): LiveMatchState {
  return {
    minute: 0,
    halftimeCompleted: false,
    home: createTeam(home),
    away: createTeam(away),
    possessionTimeline: [0],
    events: [],
    participation: {},
    pause: null,
  };
}

function cloneTeam(team: LiveTeamState): LiveTeamState {
  return {
    active: team.active.map((entry) => ({ ...entry, player: { ...entry.player } })),
    reserves: team.reserves.map((player) => ({ ...player })),
    booked: [...team.booked],
    ...(team.formation ? { formation: team.formation } : {}),
    tactic: { ...team.tactic },
    statistics: { ...team.statistics },
  };
}

function cloneState(state: LiveMatchState): LiveMatchState {
  return {
    ...state,
    home: cloneTeam(state.home),
    away: cloneTeam(state.away),
    possessionTimeline: state.possessionTimeline ? [...state.possessionTimeline] : undefined,
    events: state.events.map((event) => ({ ...event })),
    participation: { ...state.participation },
    pause: state.pause ? { ...state.pause } : null,
  };
}

function team(state: LiveMatchState, side: MatchSide) {
  return state[side];
}

function eventDetails(side: MatchSide, minute: number, player: MatchPlayer) {
  return { side, minute, playerId: player.id, playerName: player.name };
}

function effectiveRating(entry: ActivePlayer, current: LiveTeamState, minute: number) {
  const modifiers = tacticalModifiers(current.tactic);
  return Math.max(0, matchRating(entry.player) - (minute - entry.enteredAt) * (0.06 + modifiers.fatigue * 0.006));
}

export function livePlayerStamina(entry: ActivePlayer, current: LiveTeamState, minute: number) {
  const modifiers = tacticalModifiers(current.tactic);
  const ratingLoss = Math.max(0, minute - entry.enteredAt) * (0.06 + modifiers.fatigue * 0.006);
  return Math.round(clamp(entry.player.fitness - ratingLoss / matchRatingWeights.fitness, 0, 100));
}

export function liveFormation(current: LiveTeamState): Formation {
  if (current.formation && formations.includes(current.formation)) return current.formation;
  const positions = current.active.map(({ player }) => player.position);
  return formations.find((formation) => fitsLiveFormation(positions, formation)) ?? "4-4-2";
}

function ratings(current: LiveTeamState, side: MatchSide, minute: number) {
  let attack = 0;
  let defense = 0;
  for (const entry of current.active) {
    const group = positionGroup[entry.player.position];
    const rating = effectiveRating(entry, current, minute);
    attack += rating * { GK: 0, DEF: 0.45, MID: 1, ATT: 1.65 }[group];
    defense += rating * { GK: 2.1, DEF: 1.25, MID: 0.65, ATT: 0.35 }[group];
  }
  const modifiers = tacticalModifiers(current.tactic);
  return {
    attack: attack / 9 + modifiers.attack + (side === "home" ? 4 : 0),
    defense: defense / 10 + modifiers.defense,
  };
}

function control(current: LiveTeamState, side: MatchSide, minute: number) {
  return possessionControl(current.active.map((entry) => ({
    position: entry.player.position,
    rating: effectiveRating(entry, current, minute),
  })), current.tactic, side === "home");
}

function restoreMissingPossession(state: LiveMatchState) {
  const recorded = (state.home.statistics.possession ?? 0) + (state.away.statistics.possession ?? 0);
  const missingMinutes = Math.max(0, state.minute - recorded);
  if (missingMinutes) {
    state.home.statistics.possession = (state.home.statistics.possession ?? 0) + missingMinutes / 2;
    state.away.statistics.possession = (state.away.statistics.possession ?? 0) + missingMinutes / 2;
  }
  if (state.possessionTimeline && state.possessionTimeline.length > state.minute) return;
  const timeline = state.possessionTimeline ? [...state.possessionTimeline] : [0];
  const lastMinute = Math.min(state.minute, timeline.length - 1);
  const finalHomeShare = state.minute > 0 ? (state.home.statistics.possession ?? 0) / state.minute : 0.5;
  const initialHomeShare = lastMinute > 0 ? (timeline[lastMinute] ?? 0) / lastMinute : 0.5;
  for (let minute = lastMinute + 1; minute <= state.minute; minute += 1) {
    const progress = (minute - lastMinute) / Math.max(1, state.minute - lastMinute);
    timeline[minute] = minute * (initialHomeShare + (finalHomeShare - initialHomeShare) * progress);
  }
  state.possessionTimeline = timeline;
}

function removeActive(current: LiveTeamState, playerId: string) {
  const index = current.active.findIndex(({ player }) => player.id === playerId);
  return index === -1 ? undefined : current.active.splice(index, 1)[0];
}

function automaticSubstitution(
  state: LiveMatchState,
  side: MatchSide,
  replaced: ActivePlayer,
  minute: number,
  maxSubstitutions: number,
) {
  const current = team(state, side);
  if (current.statistics.substitutions >= maxSubstitutions) return;
  const group = positionGroup[replaced.player.position];
  const index = current.reserves.findIndex((player) => positionGroup[player.position] === group);
  if (index === -1) return;
  const [replacement] = current.reserves.splice(index, 1);
  current.active.push({ player: replacement, enteredAt: minute });
  current.statistics.substitutions += 1;
  state.events.push({
    ...eventDetails(side, minute, replacement), type: "SUBSTITUTION",
    replacedPlayerId: replaced.player.id, replacedPlayerName: replaced.player.name,
  });
}

function handleIncidents(
  state: LiveMatchState,
  side: MatchSide,
  minute: number,
  random: () => number,
  managedSide: MatchSide | null,
  maxSubstitutions: number,
) {
  const current = team(state, side);
  const candidate = current.active[Math.floor(random() * current.active.length)];
  if (!candidate) return null;
  const detail = eventDetails(side, minute, candidate.player);
  const modifiers = tacticalModifiers(current.tactic);
  if (random() < 0.022 + modifiers.fatigue * 0.001) {
    if (current.booked.includes(candidate.player.id) || random() < 0.018) {
      state.events.push({ ...detail, type: "RED_CARD" });
      removeActive(current, candidate.player.id);
      if (managedSide) return {
        kind: "RED_CARD", minute, side, playerId: candidate.player.id, playerName: candidate.player.name,
        message: `${candidate.player.name} foi expulso. Reorganize sua equipe antes de continuar.`,
      } satisfies LivePause;
    } else {
      current.booked.push(candidate.player.id);
      state.events.push({ ...detail, type: "YELLOW_CARD" });
    }
  }
  if (current.active.some(({ player }) => player.id === candidate.player.id) &&
      random() < 0.002 + (100 - candidate.player.fitness) * 0.00008) {
    const injuryRounds = random() < 0.8 ? 1 : 2;
    state.events.push({ ...detail, type: "INJURY", injuryRounds });
    const removed = removeActive(current, candidate.player.id);
    if (side === managedSide) return {
      kind: "INJURY", minute, side, playerId: candidate.player.id, playerName: candidate.player.name,
      message: `${candidate.player.name} se lesionou. Escolha um substituto antes de continuar.`,
    } satisfies LivePause;
    if (removed) automaticSubstitution(state, side, removed, minute, maxSubstitutions);
  }
  if (side !== managedSide && (minute === 60 || minute === 72 || minute === 82)) {
    const tired = [...current.active]
      .filter((entry) => minute - entry.enteredAt >= 55 && entry.player.position !== "GOALKEEPER")
      .sort((first, second) => effectiveRating(first, current, minute) - effectiveRating(second, current, minute))
      .find((entry) => current.reserves.some((player) =>
        positionGroup[player.position] === positionGroup[entry.player.position],
      ));
    if (tired) {
      removeActive(current, tired.player.id);
      automaticSubstitution(state, side, tired, minute, maxSubstitutions);
    }
  }
  return null;
}

function clamp(number: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, number));
}

function attempt(
  state: LiveMatchState,
  side: MatchSide,
  minute: number,
  advantage: number,
  creationFactor: number,
  random: () => number,
) {
  const current = team(state, side);
  const chance = clamp(clamp(0.122 + advantage * 0.0018, 0.025, 0.26) * creationFactor, 0.015, 0.32);
  if (!current.active.length || random() >= chance) return;
  current.statistics.shots += 1;
  if (random() >= clamp(0.38 + advantage * 0.0025, 0.15, 0.62)) return;
  current.statistics.onTarget += 1;
  if (random() >= clamp(0.29 + advantage * 0.0025, 0.12, 0.54)) return;
  const players = current.active.map(({ player }) => player);
  const forwards = players.filter((player) => positionGroup[player.position] === "ATT");
  const candidates = forwards.length && random() < 0.65 ? forwards : players;
  const scorer = candidates[Math.floor(random() * candidates.length)];
  current.statistics.goals += 1;
  state.events.push({ ...eventDetails(side, minute, scorer), type: "GOAL" });
}

function automaticPenalty(state: LiveMatchState, side: MatchSide, minute: number, random: () => number) {
  const current = team(state, side);
  if (!current.active.length) return;
  const players = current.active.map(({ player }) => player);
  const forwards = players.filter((player) => positionGroup[player.position] === "ATT");
  const candidates = forwards.length ? forwards : players;
  const taker = candidates[Math.floor(random() * candidates.length)];
  const scored = random() < 0.76;
  current.statistics.shots += 1;
  if (scored) {
    current.statistics.onTarget += 1;
    current.statistics.goals += 1;
  }
  const detail = eventDetails(side, minute, taker);
  state.events.push({ ...detail, type: "PENALTY", scored });
  if (scored) state.events.push({ ...detail, type: "GOAL" });
}

export function advanceLiveMatch(state: LiveMatchState, input: {
  managedSide: MatchSide | null;
  maxSubstitutions: number;
  minutes: number;
  seed: string;
}) {
  const next = cloneState(state);
  if (next.pause || next.minute >= matchMinutes) return next;
  if (next.minute === 45 && !next.halftimeCompleted) {
    next.pause = { kind: "HALFTIME", minute: 45, message: "Intervalo. Faça ajustes se quiser ou continue para o segundo tempo." };
    return next;
  }
  restoreMissingPossession(next);
  const target = Math.min(matchMinutes, next.minute + Math.max(1, Math.min(8, input.minutes)));
  while (next.minute < target) {
    const minute = next.minute + 1;
    next.minute = minute;
    for (const side of ["home", "away"] as const) {
      for (const { player } of team(next, side).active) {
        next.participation[player.id] = (next.participation[player.id] ?? 0) + 1;
      }
    }
    const random = seededRandom(`${input.seed}:${minute}`);
    const homePossession = homePossessionShare(
      control(next.home, "home", minute),
      control(next.away, "away", minute),
    );
    next.home.statistics.possession = (next.home.statistics.possession ?? 0) + homePossession;
    next.away.statistics.possession = (next.away.statistics.possession ?? 0) + 1 - homePossession;
    (next.possessionTimeline ??= [0])[minute] = next.home.statistics.possession;
    for (const side of ["home", "away"] as const) {
      const pause = handleIncidents(next, side, minute, random, input.managedSide, input.maxSubstitutions);
      if (pause && minute < matchMinutes) {
        next.pause = pause;
        return next;
      }
    }
    for (const side of ["home", "away"] as const) {
      if (random() >= 0.0013 || !team(next, side).active.length) continue;
      if (side === input.managedSide) {
        next.pause = { kind: "PENALTY", minute, side, message: "Pênalti para seu time. Escolha o cobrador." };
        return next;
      }
      automaticPenalty(next, side, minute, random);
    }
    const homeRatings = ratings(next.home, "home", minute);
    const awayRatings = ratings(next.away, "away", minute);
    attempt(
      next,
      "home",
      minute,
      homeRatings.attack - awayRatings.defense,
      chanceCreationFactor(homePossession, next.home.tactic),
      random,
    );
    attempt(
      next,
      "away",
      minute,
      awayRatings.attack - homeRatings.defense,
      chanceCreationFactor(1 - homePossession, next.away.tactic),
      random,
    );
    if (minute === 45 && !next.halftimeCompleted) {
      next.pause = { kind: "HALFTIME", minute, message: "Intervalo. Faça ajustes se quiser ou continue para o segundo tempo." };
      return next;
    }
  }
  return next;
}

export function resumeLiveMatch(state: LiveMatchState, maxSubstitutions = Number.POSITIVE_INFINITY) {
  const next = cloneState(state);
  if (next.pause?.kind === "PENALTY") throw new LiveMatchRuleError("Escolha o cobrador do pênalti.");
  if (next.pause?.kind === "INJURY" && next.pause.side && next.minute < matchMinutes) {
    const current = next[next.pause.side];
    if (current.active.length < 11 && current.reserves.length > 0 &&
        current.statistics.substitutions < maxSubstitutions) {
      throw new LiveMatchRuleError("Escolha um substituto para o jogador lesionado.");
    }
  }
  if (next.pause?.kind === "HALFTIME") next.halftimeCompleted = true;
  next.pause = null;
  return next;
}

export function updateLiveTactic(
  state: LiveMatchState,
  side: MatchSide,
  tactic: TacticalInput,
  formation: Formation,
) {
  const next = cloneState(state);
  if (!fitsLiveFormation(next[side].active.map(({ player }) => player.position), formation)) {
    throw new LiveMatchRuleError("A distribuição dos jogadores em campo não é compatível com essa formação.");
  }
  next[side].formation = formation;
  next[side].tactic = { ...tactic };
  return next;
}

export function substituteLivePlayer(state: LiveMatchState, input: {
  inPlayerId: string;
  managedSide: MatchSide;
  maxSubstitutions: number;
  outPlayerId?: string;
}) {
  const next = cloneState(state);
  const current = next[input.managedSide];
  if (next.minute < 1) throw new LiveMatchRuleError("A partida ainda não começou.");
  if (current.statistics.substitutions >= input.maxSubstitutions) throw new LiveMatchRuleError("Limite de substituições atingido.");
  const reserveIndex = current.reserves.findIndex((player) => player.id === input.inPlayerId);
  if (reserveIndex === -1) throw new LiveMatchRuleError("Reserva inválido.");
  let replaced: MatchPlayer | undefined;
  if (input.outPlayerId) replaced = removeActive(current, input.outPlayerId)?.player;
  const replacesInjured = !replaced && next.pause?.kind === "INJURY" && next.pause.side === input.managedSide;
  if (!replaced && !replacesInjured) throw new LiveMatchRuleError("Escolha um jogador em campo para sair.");
  if (!input.outPlayerId && current.active.length >= 11) throw new LiveMatchRuleError("Escolha um jogador em campo para sair.");
  const [replacement] = current.reserves.splice(reserveIndex, 1);
  current.active.push({ player: replacement, enteredAt: next.minute });
  current.statistics.substitutions += 1;
  const replacedPlayerId = replaced?.id ?? next.pause?.playerId;
  const replacedPlayerName = replaced?.name ?? next.pause?.playerName;
  if (!replacedPlayerId || !replacedPlayerName) throw new LiveMatchRuleError("Substituição inválida.");
  next.events.push({
    ...eventDetails(input.managedSide, next.minute, replacement), type: "SUBSTITUTION",
    replacedPlayerId, replacedPlayerName,
  });
  if (replacesInjured) next.pause = null;
  return next;
}

export function resolveLivePenalty(state: LiveMatchState, input: {
  managedSide: MatchSide;
  playerId: string;
  seed: string;
}) {
  const next = cloneState(state);
  if (next.pause?.kind !== "PENALTY" || next.pause.side !== input.managedSide) {
    throw new LiveMatchRuleError("Não há pênalti aguardando cobrança.");
  }
  const current = next[input.managedSide];
  const taker = current.active.find(({ player }) => player.id === input.playerId)?.player;
  if (!taker) throw new LiveMatchRuleError("Escolha um jogador que esteja em campo.");
  const random = seededRandom(`${input.seed}:${next.minute}:chosen-penalty:${taker.id}`);
  const probability = clamp(0.68 + (taker.overall - 50) * 0.002, 0.65, 0.9);
  const scored = random() < probability;
  current.statistics.shots += 1;
  if (scored) {
    current.statistics.onTarget += 1;
    current.statistics.goals += 1;
  }
  const detail = eventDetails(input.managedSide, next.minute, taker);
  next.events.push({ ...detail, type: "PENALTY", scored });
  if (scored) next.events.push({ ...detail, type: "GOAL" });
  next.pause = null;
  return next;
}

export function liveMatchResult(state: LiveMatchState) {
  return {
    events: state.events,
    participation: Object.entries(state.participation).map(([playerId, minutes]) => ({ playerId, minutes })),
    statistics: {
      home: state.home.statistics,
      away: state.away.statistics,
      ...(state.possessionTimeline ? { possessionTimeline: state.possessionTimeline } : {}),
    } satisfies MatchStatistics,
  };
}
