import assert from "node:assert/strict";
import { test } from "node:test";

import { seasonRules2027 as rules } from "../../src/domain/catalog";
import { cupPhaseDates, drawCup, knockout, roundRobin, seasonDates } from "../../src/domain/competitions/calendar";
import { individualRankings, type AwardFixture } from "../../src/domain/competitions/individual-awards";
import { decideKnockout } from "../../src/domain/competitions/knockout";
import { standings } from "../../src/domain/competitions/standings";

function score(homeClubId: string, awayClubId: string, homeScore: number, awayScore: number, homeDiscipline = 0) {
  return { homeClubId, awayClubId, homeScore, awayScore, homeDiscipline, awayDiscipline: 0 };
}

test("schedules a full double round-robin and calculates its final table", () => {
  const teams = Array.from({ length: 20 }, (_, index) => String(index));
  const { league, cup } = seasonDates(rules, 1);
  const fixtures = roundRobin([teams], league, 0, 2);
  assert.equal(fixtures.length, 380);
  assert.equal(league.length, 38);
  assert.ok(cup.every((day) => !league.includes(day)));
  assert.equal(new Set(fixtures.map(({ homeClubId, awayClubId }) => `${homeClubId}:${awayClubId}`)).size, 380);
  for (const day of league) {
    const dayTeams = fixtures.filter((fixture) => fixture.round === day).flatMap((fixture) => [fixture.homeClubId, fixture.awayClubId]);
    assert.equal(dayTeams.length, 20);
    assert.equal(new Set(dayTeams).size, 20);
  }
  const results = fixtures.map(({ homeClubId, awayClubId }) => score(homeClubId, awayClubId, Number(awayClubId !== "0"), Number(awayClubId === "0")));
  const [champion] = standings(teams, results, rules.leagues.A, "final");
  assert.equal(champion.clubId, "0");
  assert.equal(champion.points, 114);
  assert.equal(champion.played, 38);
});

test("ranks equal records by their head-to-head before fair play", () => {
  const scores = [score("a", "b", 1, 0, 4), score("a", "c", 0, 1), score("b", "d", 1, 0), score("d", "c", 0, 0)];
  const table = standings(["a", "b", "c", "d"], scores, rules.leagues.B, "ties");
  assert.deepEqual(table.map((row) => [row.clubId, row.points]), [["c", 4], ["a", 3], ["b", 3], ["d", 1]]);
  assert.equal(standings(["a", "b"], [score("a", "b", 0, 0, 1)], rules.leagues.B, "fair-play")[0].clubId, "b");
});

test("draws sixty-four cup entrants and yields one champion with the configured legs and extra time", () => {
  const teams = Array.from({ length: rules.cup.participants }, (_, index) => String(index));
  let seeds = drawCup(teams, "cup");
  assert.deepEqual(seeds, drawCup(teams, "cup"));
  assert.equal(new Set(seeds).size, teams.length);
  const dates = cupPhaseDates(rules.cup.legsByPhase, seasonDates(rules, 1).cup);
  for (const [phase, weeks] of dates.entries()) {
    const ties = knockout(seeds, weeks, phase);
    assert.equal(ties.length, seeds.length / 2 * rules.cup.legsByPhase[phase]);
    seeds = ties.filter(({ round }) => round === weeks.at(-1)).map(({ homeClubId, awayClubId }, index) => {
      const extraTime = phase + 1 >= rules.cup.extraTimeFromPhase;
      const result = decideKnockout(homeClubId, awayClubId, { home: 0, away: 0 }, extraTime, `${phase}-${index}`);
      assert.equal(Boolean(result.extraTime), extraTime);
      const decisive = result.penalties ?? result.aggregate;
      assert.notEqual(decisive.home, decisive.away);
      return result.winnerClubId;
    });
    assert.equal(new Set(seeds).size, seeds.length);
  }
  assert.equal(seeds.length, 1);
});

test("ranks scorers and eligible goalkeepers with deterministic tie-breakers", () => {
  const fixtures: AwardFixture[] = [
    {
      homeClubId: "a", awayClubId: "b", homeScore: 2, awayScore: 1, status: "PLAYED",
      events: [
        { type: "GOAL", side: "home", playerId: "p2", playerName: "Zeca" },
        { type: "GOAL", side: "home", playerId: "p1", playerName: "André" },
        { type: "GOAL", side: "away", playerId: "p3", playerName: "Bruno" },
      ],
      statistics: { home: { goalkeeperId: "ga" }, away: { goalkeeperId: "gb" } },
    },
    {
      homeClubId: "a", awayClubId: "c", homeScore: 0, awayScore: 0, status: "PLAYED", events: [],
      statistics: { home: { goalkeeperId: "ga" }, away: { goalkeeperId: "gc" } },
    },
    {
      homeClubId: "b", awayClubId: "a", homeScore: 0, awayScore: 1, status: "PLAYED",
      events: [{ type: "GOAL", side: "away", playerId: "p2", playerName: "Zeca" }],
      statistics: { home: { goalkeeperId: "gb" }, away: { goalkeeperId: "ga" } },
    },
  ];
  const rankings = individualRankings(fixtures, [
    { id: "ga", name: "Goleiro A", clubId: "a", overall: 70 },
    { id: "gb", name: "Goleiro B", clubId: "b", overall: 70 },
    { id: "gc", name: "Goleiro C", clubId: "c", overall: 70 },
  ]);
  assert.deepEqual(rankings.scorers.map(({ playerId, goals }) => [playerId, goals]), [["p2", 2], ["p1", 1], ["p3", 1]]);
  assert.equal(rankings.minimumGoalkeeperAppearances, 2);
  assert.deepEqual(rankings.goalkeepers.map(({ playerId, appearances, goalsAgainst }) => [playerId, appearances, goalsAgainst]), [
    ["ga", 3, 1], ["gb", 2, 3],
  ]);
});

test("uses the strongest club goalkeeper as fallback for older matches", () => {
  const rankings = individualRankings([{
    homeClubId: "a", awayClubId: "b", homeScore: 0, awayScore: 0, status: "PLAYED", events: [],
    statistics: { home: { goals: 0 }, away: { goals: 0 } },
  }], [
    { id: "ga-low", name: "Reserva", clubId: "a", overall: 60 },
    { id: "ga", name: "Titular", clubId: "a", overall: 80 },
    { id: "gb", name: "Goleiro B", clubId: "b", overall: 70 },
  ]);
  assert.deepEqual(rankings.goalkeepers.map(({ playerId }) => playerId), ["gb", "ga"]);
});
