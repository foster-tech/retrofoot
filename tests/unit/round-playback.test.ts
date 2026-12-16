import assert from "node:assert/strict";
import { test } from "node:test";

import {
  latestEventAt,
  matchesForManagedCompetition,
  pauseAtMinute,
  possessionPercentages,
  scoreAt,
} from "../../src/features/careers/round-playback";
import type { PlayedMatch } from "../../src/features/careers/round-types";

function match(id: string, competition: string, home: string, away: string, events: PlayedMatch["events"] = []): PlayedMatch {
  return {
    id,
    competition,
    homeClub: { id: home, name: home },
    awayClub: { id: away, name: away },
    attendance: 7_200,
    gateRevenueCents: "21600000",
    events,
    statistics: {
      home: { goals: 0, shots: 0, onTarget: 0, substitutions: 0 },
      away: { goals: 0, shots: 0, onTarget: 0, substitutions: 0 },
    },
    decider: null,
  };
}

test("shows only the managed competition and calculates live scores", () => {
  const managed = match("managed", "Série D", "club", "rival", [
    { type: "GOAL", minute: 12, side: "home", playerId: "p1", playerName: "Camisa 9" },
    { type: "GOAL", minute: 70, side: "away", playerId: "p2", playerName: "Rival" },
  ]);
  const matches = [managed, match("same", "Série D", "a", "b"), match("other", "Série A", "c", "d")];
  assert.deepEqual(matchesForManagedCompetition(matches, "club").map(({ id }) => id), ["managed", "same"]);
  assert.equal(scoreAt(managed, 45, "home"), 1);
  assert.equal(scoreAt(managed, 45, "away"), 0);
  assert.equal(latestEventAt(managed, 45)?.playerName, "Camisa 9");
  assert.equal(latestEventAt(managed, 5), undefined);
});

test("pauses at halftime and on critical managed-match events", () => {
  const played = match("managed", "Série D", "club", "rival", [
    { type: "INJURY", minute: 18, side: "home", playerId: "p1", playerName: "Titular", injuryRounds: 1 },
    { type: "RED_CARD", minute: 52, side: "away", playerId: "p2", playerName: "Rival" },
    { type: "PENALTY", minute: 73, side: "home", playerId: "p3", playerName: "Batedor", scored: false },
  ]);
  assert.equal(pauseAtMinute(played, "club", 18)?.key, "INJURY:18:p1");
  assert.equal(pauseAtMinute(played, "club", 45)?.halftime, true);
  assert.equal(pauseAtMinute(played, "club", 52)?.key, "RED_CARD:52:p2");
  assert.equal(pauseAtMinute(played, "club", 73)?.key, "PENALTY:73:p3");
  assert.equal(pauseAtMinute(played, "club", 30), null);
});

test("calcula percentuais de posse e preserva partidas antigas", () => {
  const played = match("managed", "Série D", "club", "rival");
  played.statistics.home.possession = 54;
  played.statistics.away.possession = 36;
  assert.deepEqual(possessionPercentages(played.statistics), { home: 60, away: 40 });
  assert.deepEqual(possessionPercentages(played.statistics, 0), { home: 50, away: 50 });
  assert.deepEqual(possessionPercentages(played.statistics, 45), { home: 55, away: 45 });
  played.statistics.possessionTimeline = [0, 0.5, 1.2];
  assert.deepEqual(possessionPercentages(played.statistics, 1), { home: 50, away: 50 });
  assert.deepEqual(possessionPercentages(played.statistics, 2), { home: 60, away: 40 });
  delete played.statistics.home.possession;
  delete played.statistics.away.possession;
  assert.equal(possessionPercentages(played.statistics), null);
});
