import assert from "node:assert/strict";
import test from "node:test";

import type { MatchEvent } from "../../src/domain/simulation/match";
import {
  activateMatchAudio,
  createMatchAudioContext,
  matchSoundEventKey,
  matchSoundForEvent,
  playMatchSound,
} from "../../src/features/careers/match-audio";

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

function fakeAudioContext(runsAfterResume = true) {
  let state: AudioContextState = "suspended";
  let resumes = 0;
  let starts = 0;
  const audioParam = {
    setValueAtTime() {},
    exponentialRampToValueAtTime() {},
  };
  const context = {
    get state() { return state; },
    currentTime: 1,
    destination: {},
    async resume() {
      resumes += 1;
      if (runsAfterResume) state = "running";
    },
    createOscillator() {
      return {
        type: "sine",
        frequency: audioParam,
        connect() {},
        disconnect() {},
        start() { starts += 1; },
        stop() {},
        addEventListener() {},
      };
    },
    createGain() {
      return {
        gain: audioParam,
        connect() {},
        disconnect() {},
      };
    },
  } as unknown as AudioContext;
  return {
    context,
    resumes: () => resumes,
    starts: () => starts,
  };
}

test("usa o Web Audio prefixado como alternativa em navegadores móveis", () => {
  const expected = fakeAudioContext().context;
  const LegacyAudioContext = function () { return expected; } as unknown as typeof AudioContext;
  assert.equal(createMatchAudioContext({ webkitAudioContext: LegacyAudioContext }), expected);
});

test("libera o contexto antes de agendar o som", async () => {
  const fake = fakeAudioContext();
  assert.equal(await activateMatchAudio(fake.context), true);
  assert.equal(fake.resumes(), 1);
  assert.equal(await playMatchSound(fake.context, "GOAL"), true);
  assert.equal(fake.starts(), 4);
});

test("informa quando o navegador mantém o áudio bloqueado", async () => {
  const fake = fakeAudioContext(false);
  assert.equal(await playMatchSound(fake.context, "WHISTLE"), false);
  assert.equal(fake.resumes(), 1);
  assert.equal(await playMatchSound(null, "GOAL"), false);
});
