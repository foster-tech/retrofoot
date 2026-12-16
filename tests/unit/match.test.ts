import assert from "node:assert/strict";
import { test } from "node:test";

import {
  fitsFormation,
  fitsLiveFormation,
  formations,
  selectLineup,
  type Formation,
  type MatchPlayer,
} from "../../src/domain/simulation/lineups";
import { simulateMatch } from "../../src/domain/simulation/match";

const positions = [
  "GOALKEEPER", "GOALKEEPER", "RIGHT_BACK", "LEFT_BACK", "CENTER_BACK", "CENTER_BACK", "CENTER_BACK",
  "MIDFIELDER", "MIDFIELDER", "MIDFIELDER", "MIDFIELDER", "DEFENSIVE_MIDFIELDER",
  "WINGER", "WINGER", "FORWARD", "FORWARD",
] as const;

function roster(team: string, overall: number): MatchPlayer[] {
  return positions.map((position, index) => ({
    position, id: `${team}-${index}`, name: `${team} ${index}`, overall, fitness: 90, morale: 55, available: true,
  }));
}

test("suporta mais formações e aceita equipes reduzidas durante a partida", () => {
  const formationPositions: Record<Formation, MatchPlayer["position"][]> = {
    "4-4-2": ["GOALKEEPER", ...Array(4).fill("CENTER_BACK"), ...Array(4).fill("MIDFIELDER"), ...Array(2).fill("FORWARD")],
    "4-3-3": ["GOALKEEPER", ...Array(4).fill("CENTER_BACK"), ...Array(3).fill("MIDFIELDER"), ...Array(3).fill("FORWARD")],
    "4-2-3-1": ["GOALKEEPER", ...Array(4).fill("CENTER_BACK"), ...Array(5).fill("MIDFIELDER"), "FORWARD"],
    "3-5-2": ["GOALKEEPER", ...Array(3).fill("CENTER_BACK"), ...Array(5).fill("MIDFIELDER"), ...Array(2).fill("FORWARD")],
    "3-4-3": ["GOALKEEPER", ...Array(3).fill("CENTER_BACK"), ...Array(4).fill("MIDFIELDER"), ...Array(3).fill("FORWARD")],
    "5-3-2": ["GOALKEEPER", ...Array(5).fill("CENTER_BACK"), ...Array(3).fill("MIDFIELDER"), ...Array(2).fill("FORWARD")],
  };

  assert.deepEqual(formations, ["4-4-2", "4-3-3", "4-2-3-1", "3-5-2", "3-4-3", "5-3-2"]);
  for (const formation of formations) {
    assert.equal(fitsFormation(formationPositions[formation], formation), true);
    assert.equal(fitsLiveFormation(formationPositions[formation].slice(0, -1), formation), true);
  }
  assert.equal(fitsLiveFormation(formationPositions["5-3-2"], "4-3-3"), false);
});

test("uses the same seed and records chronological events with a configurable substitution limit", () => {
  const players = roster("home", 60);
  const rivals = roster("away", 60);
  const input = { home: selectLineup(players, rivals), away: selectLineup(rivals, players), maxSubstitutions: 1 };
  const fixed = simulateMatch({ ...input, seed: "fixed" });
  assert.deepEqual(fixed, simulateMatch({ ...input, seed: "fixed" }));
  assert.ok(Math.abs((fixed.statistics.home.possession ?? 0) +
    (fixed.statistics.away.possession ?? 0) - 90) < 0.000_001);
  assert.equal(fixed.statistics.possessionTimeline?.length, 91);
  assert.equal(fixed.statistics.possessionTimeline?.[0], 0);
  assert.equal(fixed.statistics.possessionTimeline?.at(-1), fixed.statistics.home.possession);

  const incidents = new Set<string>();
  for (let index = 0; index < 64; index += 1) {
    const { events, statistics } = simulateMatch({ ...input, seed: `timeline-${index}` });
    const active = {
      home: new Set(input.home.starters.map((player) => player.id)),
      away: new Set(input.away.starters.map((player) => player.id)),
    };
    let minute = 0;
    for (const event of events) {
      incidents.add(event.type);
      assert.ok(event.minute >= minute && event.minute >= 1 && event.minute <= 90);
      minute = event.minute;
      const team = active[event.side];
      if (event.type === "SUBSTITUTION") {
        assert.ok(!team.has(event.playerId));
        team.delete(event.replacedPlayerId);
        team.add(event.playerId);
      } else {
        assert.ok(team.has(event.playerId));
        if (event.type === "RED_CARD" || event.type === "INJURY") team.delete(event.playerId);
      }
    }
    for (const side of ["home", "away"] as const) {
      const stats = statistics[side];
      assert.equal(stats.goals, events.filter((event) => event.side === side && event.type === "GOAL").length);
      assert.equal(stats.substitutions, events.filter((event) => event.side === side && event.type === "SUBSTITUTION").length);
      assert.ok(stats.shots >= stats.onTarget && stats.onTarget >= stats.goals);
      assert.ok(stats.substitutions <= 1);
    }
  }
  assert.ok(incidents.has("INJURY") && incidents.has("RED_CARD") && incidents.has("PENALTY"));
});

test("calibrates scoring and gives strength and attacking instructions measurable effects", () => {
  const rivals = roster("away", 60);
  const balanced = selectLineup(roster("home", 60), rivals);
  const strong = selectLineup(roster("home", 88), rivals);
  const weak = selectLineup(roster("home", 35), rivals);
  const away = selectLineup(rivals, roster("home", 60));

  function averageGoals(home: typeof balanced) {
    let goals = 0;
    for (let index = 0; index < 128; index += 1) {
      goals += simulateMatch({ home, away, maxSubstitutions: 3, seed: `distribution-${index}` }).statistics.home.goals;
    }
    return goals / 128;
  }

  const average = averageGoals(balanced);
  assert.ok(average > 0.6 && average < 2.4, `balanced goals per match: ${average}`);
  assert.ok(averageGoals(strong) > averageGoals(weak) + 0.7);
  const attacking = averageGoals({ ...balanced, tactic: { pressing: 55, style: "ATTACKING", tempo: 70 } });
  const defensive = averageGoals({ ...balanced, tactic: { pressing: 50, style: "DEFENSIVE", tempo: 40 } });
  assert.ok(attacking > defensive);
  const empty = selectLineup([], []);
  const abandoned = simulateMatch({ home: empty, away: empty, maxSubstitutions: 0, seed: "empty" });
  assert.deepEqual(abandoned.events, []);
  assert.equal(abandoned.statistics.home.goals + abandoned.statistics.away.goals, 0);
});

test("the AI adapts its formation and replaces unavailable players in a saved XI", () => {
  const team = roster("home", 65);
  const weaker = roster("away", 40);
  const stronger = roster("away", 85);
  const attacking = selectLineup(team, weaker);
  const cautious = selectLineup(team, stronger);
  assert.equal(attacking.formation, "4-3-3");
  assert.equal(cautious.formation, "3-5-2");
  assert.ok(fitsFormation(cautious.starters.map((player) => player.position), cautious.formation));
  const excluded = attacking.starters[0];
  excluded.available = false;
  const adjusted = selectLineup(team, weaker, {
    ...attacking.tactic, formation: attacking.formation,
    starters: attacking.starters.map((player) => player.id),
    reserves: attacking.reserves.map((player) => player.id),
  });
  assert.equal(adjusted.starters.length, 11);
  assert.ok(adjusted.starters.every((player) => player.available && player.id !== excluded.id));
  assert.ok(adjusted.reserves.every((player) => player.available));
});
