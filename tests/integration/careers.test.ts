import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";

import { Entitlement } from "../../src/generated/prisma/client";
import {
  advanceCareerRound,
  CareerRuleError,
  createCareer,
  deleteCareer,
  getLatestRound,
  listCareers,
} from "../../src/features/careers/service";
import { consumeGameWrite, maximumGameWrites, mutationWindowSeconds } from "../../src/features/careers/write-quota";
import { createDatabaseClient } from "../../src/infrastructure/database/client";
import { nextStadiumExpansion, playerValue } from "../../src/domain/management/rules";
import { simulationVersion } from "../../src/domain/simulation/match";
import { readCareerContext, readCareerDashboard } from "../../src/features/careers/dashboard";
import { ManagementError } from "../../src/features/management/context";
import { proposeTransfer, renewContract } from "../../src/features/management/market";
import { expandStadium } from "../../src/features/management/stadium";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL must point to the disposable integration database.");
const database = createDatabaseClient(databaseUrl);
const email = "career-flow@retrofoot.test";

after(async () => {
  await database.user.deleteMany({ where: { email } });
  await database.$disconnect();
});

test("creates and advances an idempotent Free career", async () => {
  const user = await database.user.upsert({
    where: { email },
    update: { entitlement: Entitlement.FREE },
    create: { email, name: "Career Test" },
  });
  const input = { idempotencyKey: "career-create-1", name: "Free Test", tier: "FREE" as const };
  const [first, retry] = await Promise.all([
    createCareer(database, user.id, input, () => 0),
    createCareer(database, user.id, input, () => 0.9),
  ]);
  assert.equal(retry.id, first.id);
  assert.equal(await database.game.count({ where: { userId: user.id } }), 1);

  const listed = await listCareers(database, user.id);
  assert.equal(listed[0]?.club?.currentDivision, "D");
  assert.doesNotThrow(() => JSON.stringify(listed));
  const clubId = first.managedClubId;
  assert.ok(clubId);
  assert.equal(await readCareerContext(database, "other-user", first.id), null);
  const initialContext = await readCareerContext(database, user.id, first.id);
  assert.ok(initialContext);
  const initialDashboard = await readCareerDashboard(database, initialContext);
  assert.equal(initialDashboard?.next?.round, 1);
  assert.equal(initialDashboard?.nextPositions, null);
  assert.equal(initialDashboard?.position, null);
  const initialClub = await database.gameClub.findUniqueOrThrow({ where: { id: clubId } });
  const expansion = nextStadiumExpansion(initialClub.stadiumCapacity);
  assert.ok(expansion);
  const expanded = await expandStadium(database, user.id, first.id, {
    expectedCapacity: initialClub.stadiumCapacity, expectedClubId: clubId, expectedYear: 2027,
  });
  assert.equal(expanded.stadiumCapacity, expansion.nextCapacity);
  assert.equal((await database.clubLedger.findFirstOrThrow({ where: { gameId: first.id, clubId, kind: "STADIUM" } })).amountCents, -expansion.costCents);
  const rival = await database.player.findFirstOrThrow({ where: { gameId: first.id, clubId: { not: clubId }, position: "FORWARD" } });
  const buy = {
    requestKey: randomUUID(), kind: "buy" as const, playerId: rival.id, feeCents: playerValue(rival.overall), salaryCents: rival.salaryCents, years: 2,
  };
  const [deal, repeated] = await Promise.all([
    proposeTransfer(database, user.id, first.id, buy),
    proposeTransfer(database, user.id, first.id, buy),
  ]);
  assert.ok(deal.accepted);
  assert.equal(deal.id, repeated.id);
  assert.equal(await database.clubLedger.count({ where: { gameId: first.id, sourceKey: `transfer:${deal.id}` } }), 2);
  const player = await database.player.findUniqueOrThrow({ where: { id: rival.id } });
  assert.equal(player.clubId, clubId);
  assert.equal(player.contractEndsYear, 2028);
  const renewed = await renewContract(database, user.id, first.id, player.id, { salaryCents: player.salaryCents, years: 4 });
  assert.equal(renewed.contractEndsYear, 2030);
  await assert.rejects(proposeTransfer(database, "other-user", first.id, { ...buy, requestKey: randomUUID() }),
    (error: unknown) => error instanceof ManagementError && error.code === "unavailable");
  const sale = await proposeTransfer(database, user.id, first.id, { ...buy, requestKey: randomUUID(), kind: "sell", partnerId: rival.clubId });
  assert.ok(sale.accepted);
  assert.equal((await database.player.findUniqueOrThrow({ where: { id: player.id } })).clubId, rival.clubId);
  const outsideBudget = await database.player.findFirstOrThrow({ where: { gameId: first.id, clubId: { not: clubId }, position: "FORWARD" } });
  await assert.rejects(proposeTransfer(database, user.id, first.id, { ...buy, requestKey: randomUUID(), playerId: outsideBudget.id, feeCents: 90_000_000_000n }),
    (error: unknown) => error instanceof ManagementError && error.code === "budget");
  const unavailable = await database.player.findFirstOrThrow({ where: { gameId: first.id, position: "GOALKEEPER" } });
  await database.player.update({ where: { id: unavailable.id }, data: { suspensionRounds: 1, status: "SUSPENDED" } });
  const [advance, advanceRetry] = await Promise.all([
    advanceCareerRound(database, user.id, first.id, "advance-round-1", 0),
    advanceCareerRound(database, user.id, first.id, "advance-round-1", 0),
  ]);
  assert.equal(advance.resultingRound, 1);
  assert.deepEqual(advanceRetry, advance);
  assert.equal(advance.matches.length, 40);
  assert.equal(new Set(advance.matches.flatMap(({ homeClub, awayClub }) => [homeClub.id, awayClub.id])).size, 80);
  const match = advance.matches.find(({ homeClub, awayClub }) => homeClub.id === first.managedClubId || awayClub.id === first.managedClubId);
  assert.ok(match);
  assert.equal(match.competition, "Série D");
  assert.ok(match.events.every((event) => event.playerId !== unavailable.id));
  assert.ok(match.attendance !== null && match.attendance > 0);
  assert.ok(match.gateRevenueCents !== null && BigInt(match.gateRevenueCents) > 0n);
  const persisted = await database.fixture.findUniqueOrThrow({ where: { id: match.id } });
  assert.equal(persisted.status, "PLAYED");
  assert.equal(persisted.simulationVersion, simulationVersion);
  assert.equal(persisted.homeScore, match.statistics.home.goals);
  assert.equal(persisted.awayScore, match.statistics.away.goals);
  assert.equal(persisted.attendance, match.attendance);
  assert.equal(persisted.gateRevenueCents?.toString(), match.gateRevenueCents);
  assert.equal((await database.clubLedger.findFirstOrThrow({ where: { gameId: first.id, sourceKey: `gate:${match.id}` } })).amountCents, persisted.gateRevenueCents);
  assert.equal(await database.fixture.count({ where: { gameId: first.id, status: "PLAYED" } }), 40);
  assert.equal(await database.transferDeal.count({ where: { gameId: first.id, requestKey: "ai:1:1", accepted: true } }), 1);
  assert.equal(await database.clubLedger.count({ where: { gameId: first.id, clubId, sourceKey: "wages:1:1" } }), 1);
  const account = await database.gameClub.findUniqueOrThrow({ where: { id: clubId } });
  const balance = await database.clubLedger.aggregate({ where: { gameId: first.id, clubId }, _sum: { amountCents: true } });
  assert.equal(balance._sum.amountCents, account.budgetCents);
  const currentContext = await readCareerContext(database, user.id, first.id);
  assert.ok(currentContext);
  const dashboard = await readCareerDashboard(database, currentContext);
  assert.equal(dashboard?.next?.round, 2);
  assert.ok(dashboard?.nextPositions?.home);
  assert.ok(dashboard?.nextPositions?.away);
  assert.equal(dashboard?.position?.played, 1);
  assert.equal(dashboard?.balance, account.budgetCents);
  assert.ok(dashboard?.news.some(({ category }) => category === "Resultado"));
  assert.equal((await database.player.findUniqueOrThrow({ where: { id: unavailable.id } })).status, "AVAILABLE");
  assert.deepEqual((await getLatestRound(database, user.id, first.id)).matches, advance.matches);
  await assert.rejects(
    advanceCareerRound(database, user.id, first.id, "another-tab-1", 0),
    (error: unknown) => error instanceof CareerRuleError && error.code === "ROUND_CHANGED",
  );
  await assert.rejects(
    getLatestRound(database, "another-user", first.id),
    (error: unknown) => error instanceof CareerRuleError && error.code === "NOT_FOUND",
  );

  await assert.rejects(
    createCareer(database, user.id, {
      clubId: "not-allowed",
      idempotencyKey: "premium-denied-1",
      name: "Premium Test",
      tier: "PREMIUM",
    }),
    (error: unknown) => error instanceof CareerRuleError && error.code === "FORBIDDEN",
  );

  await assert.rejects(
    deleteCareer(database, "another-user", first.id),
    (error: unknown) => error instanceof CareerRuleError && error.code === "NOT_FOUND",
  );
  assert.equal(await database.game.count({ where: { id: first.id } }), 1);
  assert.deepEqual(await deleteCareer(database, user.id, first.id), { id: first.id });
  assert.equal(await database.game.count({ where: { id: first.id } }), 0);
  assert.equal(await database.player.count({ where: { gameId: first.id } }), 0);
});

test("contabiliza o limite de escrita por conta em paralelo e abre uma nova janela", async () => {
  const user = await database.user.create({ data: { email: `quota-${randomUUID()}@retrofoot.test`, name: "Quota Test" } });
  try {
    const now = new Date("2027-01-01T12:00:00.000Z");
    const attempts = await Promise.all(Array.from({ length: maximumGameWrites + 1 }, () => consumeGameWrite(database, user.id, now)));
    assert.equal(attempts.filter(Boolean).length, maximumGameWrites);
    const nextWindow = new Date(now.getTime() + mutationWindowSeconds * 1_000);
    assert.equal(await consumeGameWrite(database, user.id, nextWindow), true);
  } finally {
    await database.user.delete({ where: { id: user.id } });
  }
});
