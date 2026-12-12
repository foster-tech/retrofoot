import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";

import { compactCatalogVersion, compactSeasonRules } from "../src/domain/catalog";
import { seasonDates } from "../src/domain/competitions/calendar";
import { maximumSquad, minimumSquad } from "../src/domain/management/rules";
import { advanceCareerRound, createCareer } from "../src/features/careers/service";
import { createDatabaseClient } from "../src/infrastructure/database/client";

const url = process.env.BENCHMARK_DATABASE_URL;
if (!url) throw new Error("Defina BENCHMARK_DATABASE_URL com um PostgreSQL descartável e o catálogo importado.");
const database = createDatabaseClient(url);
const fullSeasons = 2;
const seasonRounds = seasonDates(compactSeasonRules, 1).finalRound;
const targetP95Ms = 1_500;

function percentile(sorted: number[], percent: number) {
  return Math.round(sorted[Math.ceil(sorted.length * percent / 100) - 1]);
}

async function run() {
  const user = await database.user.create({ data: { name: "Benchmark RetroFoot", email: `bench-${randomUUID()}@retrofoot.test` } });
  try {
    const game = await createCareer(database, user.id, { name: "Benchmark", tier: "FREE", idempotencyKey: randomUUID() }, () => 0, compactCatalogVersion);
    const timings: number[] = [];
    for (let index = 0; index < fullSeasons * seasonRounds; index += 1) {
      const start = performance.now();
      const saved = await advanceCareerRound(database, user.id, game.id, `benchmark-${index}`);
      timings.push(performance.now() - start);
      assert.ok(saved.matches.every((match) => match.statistics.home.goals >= 0 && match.statistics.away.goals >= 0));
    }

    const seasons = await database.season.findMany({ where: { gameId: game.id }, orderBy: { sequence: "asc" } });
    assert.equal(seasons.length, fullSeasons + 1);
    assert.deepEqual(seasons.map(({ status }) => status), ["FINISHED", "FINISHED", "ACTIVE"]);
    const active = seasons.at(-1);
    assert.ok(active);
    assert.equal(active.currentRound, 0);
    const divisions = await database.competition.findMany({ where: { seasonId: active.id, division: { not: null } }, include: { entries: true } });
    const clubs = divisions.flatMap(({ entries }) => entries.map(({ clubId }) => clubId));
    assert.deepEqual(divisions.map(({ entries }) => entries.length).sort((a, b) => a - b), [20, 20, 20, 20]);
    assert.equal(new Set(clubs).size, 80);
    const squads = await database.player.groupBy({
      by: ["clubId"], where: { gameId: game.id, clubId: { in: clubs }, departureYear: null }, _count: true,
    });
    assert.equal(squads.length, clubs.length);
    assert.ok(squads.every(({ _count }) => _count >= minimumSquad && _count <= maximumSquad));
    const accounts = await database.gameClub.findMany({ where: { gameId: game.id }, select: { id: true, budgetCents: true } });
    const ledger = await database.clubLedger.groupBy({ by: ["clubId"], where: { gameId: game.id }, _sum: { amountCents: true }, _count: true });
    const totals = new Map(ledger.map((row) => [row.clubId, row._sum.amountCents ?? 0n]));
    assert.ok(accounts.every(({ id, budgetCents }) => budgetCents >= 0n && totals.get(id) === budgetCents));
    const matches = await database.fixture.count({ where: { gameId: game.id, status: "PLAYED" } });
    const entries = ledger.reduce((total, row) => total + row._count, 0);
    assert.equal(matches, 1_434 * fullSeasons);
    assert.ok(entries < 12_000 * fullSeasons);
    assert.ok(accounts.length <= 84);

    timings.sort((a, b) => a - b);
    console.log(JSON.stringify({
      seasons: fullSeasons, rounds: timings.length, matches, ledgerEntries: entries, clubRecords: accounts.length,
      medianMs: percentile(timings, 50), p95Ms: percentile(timings, 95), maxMs: Math.round(timings.at(-1) ?? 0), p95TargetMs: targetP95Ms,
    }));
  } finally {
    await database.user.delete({ where: { id: user.id } });
  }
}

void run().catch((error: unknown) => {
  if (error instanceof assert.AssertionError) console.error(error.message);
  else console.error(error instanceof Error ? error.name : "BenchmarkError");
  process.exitCode = 1;
}).finally(() => database.$disconnect());
