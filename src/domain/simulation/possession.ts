import type { MatchPlayer } from "./lineups";
import { positionGroup } from "./lineups";
import type { TacticalInput } from "./tactics";

type PossessionPlayer = {
  position: MatchPlayer["position"];
  rating: number;
};

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

export function possessionControl(
  players: readonly PossessionPlayer[],
  tactic: TacticalInput,
  homeAdvantage = false,
) {
  if (!players.length) return 0;
  const positionalControl = players.reduce((total, player) => total + player.rating * {
    GK: 0.15,
    DEF: 0.55,
    MID: 1.4,
    ATT: 0.65,
  }[positionGroup[player.position]], 0);
  const styleControl = {
    ATTACKING: 2,
    BALANCED: 3,
    COUNTER_ATTACK: -6,
    DEFENSIVE: -3,
  }[tactic.style];
  const tacticalControl = styleControl + (tactic.pressing - 50) * 0.12 - (tactic.tempo - 50) * 0.08;
  return Math.max(1, positionalControl / 6 + tacticalControl + (homeAdvantage ? 2 : 0));
}

export function homePossessionShare(homeControl: number, awayControl: number) {
  if (homeControl <= 0 && awayControl <= 0) return 0.5;
  if (homeControl <= 0) return 0;
  if (awayControl <= 0) return 1;
  return clamp(homeControl / (homeControl + awayControl), 0.25, 0.75);
}

export function chanceCreationFactor(possessionShare: number, tactic: TacticalInput) {
  const counterAttack = tactic.style === "COUNTER_ATTACK"
    ? Math.max(0, 0.5 - possessionShare) * 1.5
    : 0;
  return clamp(possessionShare * 2 + counterAttack, 0.55, 1.45);
}
