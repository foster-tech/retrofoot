import assert from "node:assert/strict";
import test from "node:test";

import { liveSpeedPlan, liveSpeeds, nextPlaybackMinute } from "../../src/features/careers/live-playback";

test("anima todas as velocidades minuto a minuto", () => {
  for (const speed of liveSpeeds) {
    const plan = liveSpeedPlan(speed);
    assert.equal(nextPlaybackMinute(12, 12 + plan.batchMinutes), 13);
  }

  assert.equal(nextPlaybackMinute(18, 18), 18);
});

test("aumenta a velocidade pela duração sem exceder cinquenta lotes por minuto", () => {
  const durations = liveSpeeds.map((speed) => liveSpeedPlan(speed).minuteDurationMs);
  assert.deepEqual(durations, [2_400, 1_600, 600, 300, 150]);

  for (const speed of liveSpeeds) {
    const plan = liveSpeedPlan(speed);
    assert.ok(plan.batchMinutes * plan.minuteDurationMs >= 1_200);
  }
});
