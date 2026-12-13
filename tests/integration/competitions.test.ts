import assert from "node:assert/strict";
import { after, test } from "node:test";

import { CATALOG_VERSION, seasonRules2027 as rules } from "../../src/domain/catalog";
import { seasonDates } from "../../src/domain/competitions/calendar";
import type { LeagueOutcome } from "../../src/domain/competitions/pyramid";
import { createCareer } from "../../src/features/careers/service";
import { getCompetitionOverview } from "../../src/features/competitions/overview";
import { completeSeasonRound } from "../../src/features/competitions/progress";
import { acceptCoachOffer } from "../../src/features/management/coach";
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
  let game = await createCareer(database, user.id, { tier: "FREE", name: "Campeonato", idempotencyKey: "season-flow-1" }, () => 0, CATALOG_VERSION);
  const relegated = game.managedClubId;
  assert.ok(relegated);
  const history = new Map<string, unknown>();
  let retiringId: string | undefined;
  let retiringClub: string | undefined;

  for (const year of [2027, 2028]) {
    const season = await database.season.findFirstOrThrow({ where: { gameId: game.id, status: "ACTIVE" } });
    assert.equal(season.year, year);
    assert.equal(season.calendarStartRound, 1);
    if (year === 2028) {
      assert.ok(game.managedClubId);
      const veteran = await database.player.findFirstOrThrow({ where: { gameId: game.id, clubId: game.managedClubId, position: "GOALKEEPER", departureYear: null } });
      retiringId = veteran.id;
      retiringClub = veteran.clubId;
      await database.player.update({ where: { id: veteran.id }, data: { birthDate: new Date("1985-01-01") } });
      game = await database.game.update({ where: { id: game.id }, data: { coachReputation: 50 } });
    }
    const { finalRound } = seasonDates(rules, 1);
    for (let round = 1; round <= finalRound; round += 1) {
      game = await database.$transaction(async (transaction) => {
        const where = { round, status: "SCHEDULED", competition: { seasonId: season.id } } as const;
        const played = { status: "PLAYED", playedAt: new Date(Date.UTC(year, 0, round)) } as const;
        const managed = game.managedClubId;
        const loses = year === 2027 ? 1 : 0;
        await transaction.fixture.updateMany({ where: { ...where, homeClubId: managed ?? "" }, data: { ...played, homeScore: 1 - loses, awayScore: loses } });
        await transaction.fixture.updateMany({ where: { ...where, awayClubId: managed ?? "" }, data: { ...played, homeScore: loses, awayScore: 1 - loses } });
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
  assert.equal(await database.clubLedger.count({ where: { gameId: game.id, sourceKey: { startsWith: "award-goalkeeper:" } } }), 10);
  assert.ok(retiringId && retiringClub);
  const retired = await database.player.findUniqueOrThrow({ where: { id: retiringId } });
  assert.equal(retired.departureReason, "RETIRED");
  assert.equal(retired.departureYear, 2029);
  assert.equal(await database.player.count({ where: { clubId: retiringClub, departureYear: null, position: "GOALKEEPER" } }), 2);
  const offer = await database.coachOffer.findFirstOrThrow({ where: { gameId: game.id, year: 2029, club: { currentDivision: "B" } } });
  const accepted = await acceptCoachOffer(database, user.id, game.id, offer.id);
  assert.ok(accepted.acceptedAt);
  const moved = await database.game.findUniqueOrThrow({ where: { id: game.id } });
  assert.equal(moved.tier, "FREE");
  assert.equal(moved.managedClubId, offer.clubId);
  assert.ok(moved.coachReputation >= offer.requiredReputation);
  const moves = await database.coachMove.findMany({ where: { gameId: game.id }, orderBy: { year: "asc" } });
  assert.deepEqual(moves.map(({ kind }) => kind), ["STARTED", "DISMISSED", "HIRED"]);
  const view = await getCompetitionOverview(database, user.id, game.id, { ano: "2027", torneio: "D", fase: "0" });
  assert.ok(view && "tables" in view && view.tables?.length === 8);
  const cup = await getCompetitionOverview(database, user.id, game.id, { ano: "2027", torneio: "copa" });
  assert.ok(cup?.bracket && cup.bracket.length === 1);
  assert.equal(cup.bracket[0].legs.length, 2);
  assert.equal(cup.bracket[0].decider?.winnerClubId, cup.outcome?.champion);
});
