export type TacticalInput = {
  pressing: number;
  style: "ATTACKING" | "BALANCED" | "COUNTER_ATTACK" | "DEFENSIVE";
  tempo: number;
};

export function tacticalModifiers(tactic: TacticalInput) {
  const style = {
    ATTACKING: { attack: 8, defense: -4 },
    BALANCED: { attack: 0, defense: 0 },
    COUNTER_ATTACK: { attack: 4, defense: 2 },
    DEFENSIVE: { attack: -4, defense: 8 },
  }[tactic.style];
  return {
    attack: style.attack + Math.round((tactic.tempo - 50) / 10),
    defense: style.defense + Math.round((tactic.pressing - 50) / 10),
    fatigue: Math.max(0, Math.round((tactic.pressing + tactic.tempo - 100) / 20)),
  };
}
