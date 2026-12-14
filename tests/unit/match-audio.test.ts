import assert from "node:assert/strict";
import test from "node:test";

import type { MatchEvent } from "../../src/domain/simulation/match";
import { matchSoundEventKey, matchSoundForEvent } from "../../src/features/careers/match-audio";

const goal = { minute: 22, side: "home", playerId: "9", playerName: "Atacante", type: "GOAL" } satisfies MatchEvent;

test("toca os sons apenas para gol e expulsão do clube treinado", () => {
  assert.equal(matchSoundForEvent(goal, "home"), "GOAL");
  assert.equal(matchSoundForEvent({ ...goal, type: "RED_CARD" }, "home"), "WHISTLE");
  assert.equal(matchSoundForEvent({ ...goal, type: "PENALTY", scored: true }, "home"), "GOAL");
  assert.equal(matchSoundForEvent({ ...goal, type: "PENALTY", scored: false }, "home"), null);
  assert.equal(matchSoundForEvent(goal, "away"), null);
});

test("identifica o mesmo evento de forma estável para evitar repetição", () => {
  assert.equal(matchSoundEventKey(goal), "22:home:GOAL:9");
  assert.equal(matchSoundEventKey({ ...goal }), matchSoundEventKey(goal));
});
