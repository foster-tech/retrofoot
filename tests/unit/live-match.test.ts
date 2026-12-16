import assert from "node:assert/strict";
import { test } from "node:test";

import {
  advanceLiveMatch,
  createLiveMatch,
  liveFormation,
  livePlayerStamina,
  LiveMatchRuleError,
  resolveLivePenalty,
  resumeLiveMatch,
  substituteLivePlayer,
  updateLiveTactic,
} from "../../src/domain/simulation/live-match";
import { positionGroup, selectLineup, type MatchPlayer } from "../../src/domain/simulation/lineups";

const positions = [
  "GOALKEEPER", "GOALKEEPER", "RIGHT_BACK", "LEFT_BACK", "CENTER_BACK", "CENTER_BACK", "CENTER_BACK",
  "MIDFIELDER", "MIDFIELDER", "MIDFIELDER", "MIDFIELDER", "DEFENSIVE_MIDFIELDER",
  "WINGER", "WINGER", "FORWARD", "FORWARD",
] as const;

function roster(team: string, fitness = 90): MatchPlayer[] {
  return positions.map((position, index) => ({
    position, id: `${team}-${index}`, name: `${team} ${index}`,
    overall: 65, fitness, morale: 55, available: true,
  }));
}

function match(fitness = 90) {
  const home = roster("home", fitness);
  const away = roster("away", fitness);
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
  assert.equal(state.pause, null);
  assert.equal(state.halftimeCompleted, true);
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

  state = updateLiveTactic(
    state,
    "home",
    { pressing: 70, style: "ATTACKING", tempo: 75 },
    state.home.formation ?? "4-4-2",
  );
  assert.deepEqual(state.home.tactic, { pressing: 70, style: "ATTACKING", tempo: 75 });
});

test("mostra o fôlego atual e considera minutos e intensidade tática", () => {
  const state = match();
  const starter = state.home.active[0];
  assert.equal(livePlayerStamina(starter, state.home, 0), starter.player.fitness);

  const balanced = livePlayerStamina(starter, state.home, 60);
  state.home.tactic = { pressing: 100, style: "ATTACKING", tempo: 100 };
  const intense = livePlayerStamina(starter, state.home, 60);
  assert.ok(balanced < starter.player.fitness);
  assert.ok(intense < balanced);
});

test("registra a posse ao vivo e recupera partidas antigas sem esse campo", () => {
  let state = advanceLiveMatch(match(), { managedSide: null, maxSubstitutions: 5, minutes: 8, seed: "possession" });
  assert.ok(Math.abs((state.home.statistics.possession ?? 0) +
    (state.away.statistics.possession ?? 0) - state.minute) < 0.000_001);
  assert.equal(state.possessionTimeline?.length, state.minute + 1);
  assert.equal(state.possessionTimeline?.[0], 0);
  assert.equal(state.possessionTimeline?.at(-1), state.home.statistics.possession);

  state.home.statistics.possession = undefined;
  state.away.statistics.possession = undefined;
  state.possessionTimeline = undefined;
  state = advanceLiveMatch(state, { managedSide: null, maxSubstitutions: 5, minutes: 1, seed: "legacy-possession" });
  assert.ok(Math.abs((state.home.statistics.possession ?? 0) +
    (state.away.statistics.possession ?? 0) - state.minute) < 0.000_001);
  assert.equal(state.possessionTimeline?.length, state.minute + 1);
});

test("altera a formação em jogo após uma substituição compatível", () => {
  let state = advanceLiveMatch(match(), { managedSide: null, maxSubstitutions: 5, minutes: 1, seed: "formation" });
  const leaving = state.home.active.find(({ player }) => positionGroup[player.position] === "MID")?.player;
  const entering = state.home.reserves.find((player) => positionGroup[player.position] === "ATT");
  assert.ok(leaving && entering);
  state = substituteLivePlayer(state, {
    managedSide: "home", maxSubstitutions: 5, inPlayerId: entering.id, outPlayerId: leaving.id,
  });
  state = updateLiveTactic(state, "home", state.home.tactic, "4-3-3");
  assert.equal(state.home.formation, "4-3-3");
  assert.throws(() => updateLiveTactic(state, "home", state.home.tactic, "5-3-2"), LiveMatchRuleError);
});

test("infere a formação de partidas salvas antes do campo existir", () => {
  const state = match();
  state.home.formation = undefined;
  assert.equal(liveFormation(state.home), "4-4-2");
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

test("não pausa após expulsão ou lesão ocorrida no minuto final", () => {
  const redCardState = match();
  redCardState.minute = 89;
  redCardState.halftimeCompleted = true;
  redCardState.home.booked = redCardState.home.active.map(({ player }) => player.id);
  const afterRedCard = advanceLiveMatch(redCardState, {
    managedSide: "home", maxSubstitutions: 5, minutes: 1, seed: "final-RED_CARD-51",
  });
  assert.equal(afterRedCard.minute, 90);
  assert.ok(afterRedCard.events.some((event) =>
    event.minute === 90 && event.side === "home" && event.type === "RED_CARD",
  ));
  assert.equal(afterRedCard.pause, null);

  const injuryState = match(0);
  injuryState.minute = 89;
  injuryState.halftimeCompleted = true;
  const afterInjury = advanceLiveMatch(injuryState, {
    managedSide: "home", maxSubstitutions: 5, minutes: 1, seed: "final-INJURY-54",
  });
  assert.equal(afterInjury.minute, 90);
  assert.ok(afterInjury.events.some((event) =>
    event.minute === 90 && event.side === "home" && event.type === "INJURY",
  ));
  assert.equal(afterInjury.pause, null);
});

test("recupera expulsão ou lesão já pausada aos 90 minutos", () => {
  const redCardState = match();
  redCardState.minute = 90;
  redCardState.halftimeCompleted = true;
  redCardState.pause = {
    kind: "RED_CARD", minute: 90, side: "home", playerId: "home-1",
    playerName: "home 1", message: "Expulsão.",
  };
  assert.equal(resumeLiveMatch(redCardState, 5).pause, null);

  const state = match();
  state.minute = 90;
  state.halftimeCompleted = true;
  const injured = state.home.active.shift()?.player;
  assert.ok(injured);
  state.pause = {
    kind: "INJURY", minute: 90, side: "home", playerId: injured.id,
    playerName: injured.name, message: "Lesão.",
  };

  const recovered = resumeLiveMatch(state, 5);
  assert.equal(recovered.pause, null);
  assert.equal(recovered.home.statistics.substitutions, 0);
});

test("mantém a escolha do cobrador para pênalti no minuto final", () => {
  const state = match();
  state.minute = 89;
  state.halftimeCompleted = true;
  const paused = advanceLiveMatch(state, {
    managedSide: "home", maxSubstitutions: 5, minutes: 1, seed: "final-PENALTY-1559",
  });
  assert.equal(paused.minute, 90);
  assert.equal(paused.pause?.kind, "PENALTY");
  assert.throws(() => resumeLiveMatch(paused, 5), LiveMatchRuleError);

  const taker = paused.home.active.at(-1)?.player;
  assert.ok(taker);
  const resolved = resolveLivePenalty(paused, { managedSide: "home", playerId: taker.id, seed: "final" });
  assert.equal(resolved.pause, null);
  assert.ok(resolved.events.some((event) => event.minute === 90 && event.type === "PENALTY"));
});
