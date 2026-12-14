import assert from "node:assert/strict";
import { test } from "node:test";

import {
  advanceLiveMatch,
  createLiveMatch,
  LiveMatchRuleError,
  resolveLivePenalty,
  resumeLiveMatch,
  substituteLivePlayer,
  updateLiveTactic,
} from "../../src/domain/simulation/live-match";
import { selectLineup, type MatchPlayer } from "../../src/domain/simulation/lineups";

const positions = [
  "GOALKEEPER", "GOALKEEPER", "RIGHT_BACK", "LEFT_BACK", "CENTER_BACK", "CENTER_BACK", "CENTER_BACK",
  "MIDFIELDER", "MIDFIELDER", "MIDFIELDER", "MIDFIELDER", "DEFENSIVE_MIDFIELDER",
  "WINGER", "WINGER", "FORWARD", "FORWARD",
] as const;

function roster(team: string): MatchPlayer[] {
  return positions.map((position, index) => ({
    position, id: `${team}-${index}`, name: `${team} ${index}`,
    overall: 65, fitness: 90, morale: 55, available: true,
  }));
}

function match() {
  const home = roster("home");
  const away = roster("away");
  return createLiveMatch(selectLineup(home, away), selectLineup(away, home));
}

test("avança progressivamente e pausa no intervalo antes do segundo tempo", () => {
  let state = match();
  while (!state.pause) {
    state = advanceLiveMatch(state, { managedSide: null, maxSubstitutions: 5, minutes: 8, seed: "halftime" });
  }
  assert.equal(state.minute, 45);
  assert.equal(state.pause?.kind, "HALFTIME");

  state = resumeLiveMatch(state, 5);
  assert.equal(state.pause, null);
  assert.equal(state.halftimeCompleted, true);
  assert.equal(state.home.statistics.substitutions, 0);
  state = advanceLiveMatch(state, { managedSide: null, maxSubstitutions: 5, minutes: 1, seed: "halftime" });
  assert.equal(state.minute, 46);
});

test("aplica substituição e tática somente aos próximos lances", () => {
  let state = advanceLiveMatch(match(), { managedSide: null, maxSubstitutions: 5, minutes: 1, seed: "manual" });
  const leaving = state.home.active[0].player;
  const entering = state.home.reserves[0];
  state = substituteLivePlayer(state, {
    managedSide: "home", maxSubstitutions: 5, inPlayerId: entering.id, outPlayerId: leaving.id,
  });
  assert.ok(state.home.active.some(({ player }) => player.id === entering.id));
  assert.ok(!state.home.active.some(({ player }) => player.id === leaving.id));
  assert.equal(state.home.statistics.substitutions, 1);

  state = updateLiveTactic(state, "home", { pressing: 70, style: "ATTACKING", tempo: 75 });
  assert.deepEqual(state.home.tactic, { pressing: 70, style: "ATTACKING", tempo: 75 });
});

test("exige e registra o substituto de um lesionado antes de continuar", () => {
  const state = match();
  state.minute = 18;
  const injured = state.home.active.shift()?.player;
  assert.ok(injured);
  state.pause = {
    kind: "INJURY", minute: 18, side: "home", playerId: injured.id,
    playerName: injured.name, message: "Lesão.",
  };
  assert.throws(() => resumeLiveMatch(state, 5), LiveMatchRuleError);

  const entering = state.home.reserves[0];
  const changed = substituteLivePlayer(state, {
    managedSide: "home", maxSubstitutions: 5, inPlayerId: entering.id,
  });
  assert.equal(changed.pause, null);
  assert.ok(changed.home.active.some(({ player }) => player.id === entering.id));
  const event = changed.events.at(-1);
  assert.equal(event?.type, "SUBSTITUTION");
  if (event?.type === "SUBSTITUTION") assert.equal(event.replacedPlayerId, injured.id);
});

test("só resolve o pênalti depois que o treinador escolhe o cobrador", () => {
  const state = match();
  state.minute = 37;
  state.pause = { kind: "PENALTY", minute: 37, side: "home", message: "Escolha o cobrador." };
  assert.throws(() => resumeLiveMatch(state, 5), LiveMatchRuleError);
  assert.equal(state.events.length, 0);

  const taker = state.home.active.at(-1)?.player;
  assert.ok(taker);
  const resolved = resolveLivePenalty(state, { managedSide: "home", playerId: taker.id, seed: "penalty" });
  const penalty = resolved.events.find((event) => event.type === "PENALTY");
  assert.equal(penalty?.playerId, taker.id);
  assert.equal(resolved.pause, null);
});
