export const liveSpeeds = [0.25, 0.5, 1, 2, 4] as const;

export type LiveSpeed = (typeof liveSpeeds)[number];

type LiveSpeedPlan = {
  batchMinutes: number;
  minuteDurationMs: number;
};

const plans: Record<LiveSpeed, LiveSpeedPlan> = {
  0.25: { batchMinutes: 1, minuteDurationMs: 2_400 },
  0.5: { batchMinutes: 1, minuteDurationMs: 1_600 },
  1: { batchMinutes: 2, minuteDurationMs: 600 },
  2: { batchMinutes: 4, minuteDurationMs: 300 },
  4: { batchMinutes: 8, minuteDurationMs: 150 },
};

export function liveSpeedPlan(speed: number): LiveSpeedPlan {
  return plans[liveSpeeds.find((value) => value === speed) ?? 0.5];
}

export function nextPlaybackMinute(current: number, target: number) {
  return Math.min(current + 1, target);
}
