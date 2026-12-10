import assert from "node:assert/strict";
import { after, test } from "node:test";

import { seasonRules2027 as rules } from "../../src/domain/catalog";
import { seasonDates } from "../../src/domain/competitions/calendar";
import type { LeagueOutcome } from "../../src/domain/competitions/pyramid";
import { createCareer } from "../../src/features/careers/service";
import { getCompetitionOverview } from "../../src/features/competitions/overview";
import { completeSeasonRound } from "../../src/features/competitions/progress";
import { createDatabaseClient } from "../../src/infrastructure/database/client";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL must point to the disposable integration database.");
const database = createDatabaseClient(databaseUrl);
const email = "competition-flow@retrofoot.test";

after(async () => {
  await database.user.deleteMany({ where: { email } });
  await database.$disconnect();
});

test("completes the group and knockout phases across two seasons and preserves the relegated club's history", async () => {
  const user = await database.user.create({ data: { email, name: "Competition Test" } });
  let game = await createCareer(database, user.id, { tier: "FREE", name: "Campeonato", idempotencyKey: "season-flow-1" }, () => 0);
  const relegated = game.managedClubId;
  assert.ok(relegated);
  const history = new Map<string, unknown>();

  for (const year of [2027, 2028]) {
    const season = await database.season.findFirstOrThrow({ where: { gameId: game.id, status: "ACTIVE" } });
    assert.equal(season.year, year);
    assert.equal(season.calendarStartRound, 1);
    const { finalRound } = seasonDates(rules, 1);
    for (let round = 1; round <= finalRound; round += 1) {
      game = await database.$transaction(async (transaction) => {
        const where = { round, status: "SCHEDULED", competition: { seasonId: season.id } } as const;
        const played = { status: "PLAYED", playedAt: new Date(Date.UTC(year, 0, round)) } as const;
        if (year === 2027) {
          await transaction.fixture.updateMany({ where: { ...where, homeClubId: relegated }, data: { ...played, homeScore: 0, awayScore: 1 } });
          await transaction.fixture.updateMany({ where: { ...where, awayClubId: relegated }, data: { ...played, homeScore: 1, awayScore: 0 } });
        }
        await transaction.fixture.updateMany({ where, data: { ...played, homeScore: 0, awayScore: 0 } });
        await transaction.season.update({ where: { id: season.id }, data: { currentRound: round } });
        const result = await completeSeasonRound(transaction, game, season, round);
        return transaction.game.update({ where: { id: game.id }, data: { managedClubId: result.managedClubId } });
      });
    }
    const finished = await database.season.findUniqueOrThrow({ where: { id: season.id }, include: { competitions: { include: { entries: true } } } });
    assert.equal(finished.status, "FINISHED");
    for (const competition of finished.competitions) {
      const outcome = competition.outcome as LeagueOutcome;
      assert.ok(outcome.champion && competition.entries.some(({ clubId }) => clubId === outcome.champion));
      if (competition.division) {
        assert.equal(outcome.promoted.length, rules.leagues[competition.division].promotionSlots);
        assert.equal(outcome.relegated.length, rules.leagues[competition.division].relegationSlots);
      }
      history.set(competition.id, outcome);
    }
    const next = await database.season.findFirstOrThrow({ where: { gameId: game.id, status: "ACTIVE" }, include: { competitions: { include: { entries: true } } } });
    const divisions = next.competitions.filter((competition) => competition.division);
    assert.deepEqual(divisions.map(({ entries }) => entries.length).sort((a, b) => a - b), [20, 20, 20, 64]);
    assert.equal(new Set(divisions.flatMap(({ entries }) => entries.map(({ clubId }) => clubId))).size, 124);
    if (year === 2027) {
      assert.notEqual(game.managedClubId, relegated);
      assert.ok(!divisions.some(({ entries }) => entries.some(({ clubId }) => clubId === relegated)));
    }
    assert.equal(next.competitions.find(({ type }) => type === "CUP")?.entries.length, 64);
  }
  const saved = await database.competition.findMany({ where: { id: { in: [...history.keys()] } } });
  assert.equal(saved.length, 10);
  for (const competition of saved) assert.deepEqual(competition.outcome, history.get(competition.id));
  const view = await getCompetitionOverview(database, user.id, game.id, { ano: "2027", torneio: "D", fase: "0" });
  assert.ok(view && "tables" in view && view.tables?.length === 8);
});
