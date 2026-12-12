import { matchdayGate, payWages, startingBudgets } from "@/domain/management/rules";
import type { LedgerKind, Prisma, Season } from "@/generated/prisma/client";

import { participatingClubIds } from "./context";

type Entry = {
  clubId: string; kind: LedgerKind; sourceKey: string; amountCents: bigint; obligationCents?: bigint;
};

async function changeBalances(database: Prisma.TransactionClient, gameId: string, amounts: { clubId: string; amountCents: bigint }[]) {
  const totals = new Map<string, bigint>();
  for (const { clubId, amountCents } of amounts) totals.set(clubId, (totals.get(clubId) ?? 0n) + amountCents);
  if (!totals.size) return;
  const changes = Array.from(totals, ([id, amount]) => ({ id, amount: amount.toString() }));
  await database.$executeRaw`
    UPDATE game_clubs AS c SET budget_cents = c.budget_cents + d.amount, updated_at = CURRENT_TIMESTAMP
    FROM jsonb_to_recordset(${JSON.stringify(changes)}::jsonb) AS d(id text, amount bigint)
    WHERE c.game_id = ${gameId} AND c.id = d.id
  `;
}

export async function postLedger(database: Prisma.TransactionClient, season: Season, round: number, entries: Entry[]) {
  if (!entries.length) return [];
  const posted = await database.clubLedger.createManyAndReturn({
    data: entries.map((entry) => ({ ...entry, gameId: season.gameId, year: season.year, round })),
    skipDuplicates: true,
    select: { clubId: true, amountCents: true },
  });
  await changeBalances(database, season.gameId, posted);
  return posted;
}

export async function openClubAccounts(database: Prisma.TransactionClient, season: Season) {
  const newAccounts = await database.gameClub.findMany({
    where: { gameId: season.gameId, ledger: { none: { sourceKey: "opening" } } },
    select: { id: true, budgetCents: true, currentDivision: true },
  });
  if (!newAccounts.length) return;
  const balances = new Map(newAccounts.map((club) => [club.id, club.budgetCents]));
  const opened = await database.clubLedger.createManyAndReturn({
    data: newAccounts.map((club) => ({
      gameId: season.gameId, clubId: club.id, year: season.year, round: season.currentRound,
      kind: "OPENING", sourceKey: "opening", amountCents: club.budgetCents || startingBudgets[club.currentDivision],
    })),
    skipDuplicates: true,
    select: { clubId: true, amountCents: true },
  });
  await changeBalances(database, season.gameId, opened.map((entry) => ({
    ...entry, amountCents: entry.amountCents - (balances.get(entry.clubId) ?? 0n),
  })));
}

export async function settleRoundFinances(database: Prisma.TransactionClient, season: Season, round: number, fixtureIds: string[]) {
  await openClubAccounts(database, season);
  const fixtures = await database.fixture.findMany({
    where: { gameId: season.gameId, id: { in: fixtureIds }, status: "PLAYED" },
    select: {
      id: true, homeClubId: true, awayClubId: true, homeScore: true, awayScore: true,
      homeClub: { select: { reputation: true, stadiumCapacity: true } },
      awayClub: { select: { reputation: true } },
    },
  });
  const gates = fixtures.map((fixture) => ({
    fixture,
    ...matchdayGate(fixture.homeClub.stadiumCapacity, fixture.homeClub.reputation, fixture.awayClub.reputation),
  }));
  if (gates.length) {
    const gateUpdates = gates.map(({ fixture, attendance, revenueCents }) => ({
      id: fixture.id, attendance, gate_revenue_cents: revenueCents.toString(),
    }));
    await database.$executeRaw`
      UPDATE fixtures AS f SET attendance = r.attendance, gate_revenue_cents = r.gate_revenue_cents
      FROM jsonb_to_recordset(${JSON.stringify(gateUpdates)}::jsonb) AS r(id text, attendance int, gate_revenue_cents bigint)
      WHERE f.id = r.id AND f.game_id = ${season.gameId}
    `;
  }
  await postLedger(database, season, round, gates.flatMap(({ fixture, revenueCents }): Entry[] => {
    const entries: Entry[] = [{ clubId: fixture.homeClubId, sourceKey: `gate:${fixture.id}`, kind: "GATE", amountCents: revenueCents }];
    if (fixture.homeScore !== null && fixture.awayScore !== null && fixture.homeScore !== fixture.awayScore) {
      entries.push({
        clubId: fixture.homeScore > fixture.awayScore ? fixture.homeClubId : fixture.awayClubId,
        sourceKey: `win:${fixture.id}`, kind: "PRIZE", amountCents: revenueCents / 2n,
      });
    }
    return entries;
  }));

  const active = await participatingClubIds(database, season.gameId, season.id);
  const sourceKey = `wages:${season.sequence}:${round}`;
  const clubs = await database.gameClub.findMany({
    where: { gameId: season.gameId, id: { in: active }, ledger: { none: { sourceKey } } },
    select: { id: true, budgetCents: true, wageArrearsCents: true },
  });
  if (!clubs.length) return;
  const payroll = await database.player.groupBy({
    by: ["clubId"], where: { gameId: season.gameId, clubId: { in: clubs.map(({ id }) => id) }, departureYear: null }, _sum: { salaryCents: true },
  });
  const wages = new Map(payroll.map(({ clubId, _sum }) => [clubId, _sum.salaryCents ?? 0n]));
  const payments = clubs.map((club) => {
    const monthly = wages.get(club.id) ?? 0n;
    const installment = monthly / 4n + (BigInt((round - 1) % 4) < monthly % 4n ? 1n : 0n);
    return { clubId: club.id, ...payWages(club.budgetCents, installment, club.wageArrearsCents) };
  });
  const posted = await postLedger(database, season, round, payments.map(({ clubId, paid, due }) => ({
    clubId, sourceKey, kind: "PAYROLL", amountCents: -paid, obligationCents: due,
  })));
  const paidClubs = new Set(posted.map(({ clubId }) => clubId));
  const balances = payments.filter(({ clubId }) => paidClubs.has(clubId)).map(({ clubId, arrears }) => ({ clubId, arrears: arrears.toString() }));
  if (balances.length) {
    await database.$executeRaw`
      UPDATE game_clubs AS c SET wage_arrears_cents = d.arrears, updated_at = CURRENT_TIMESTAMP
      FROM jsonb_to_recordset(${JSON.stringify(balances)}::jsonb) AS d("clubId" text, arrears bigint)
      WHERE c.game_id = ${season.gameId} AND c.id = d."clubId"
    `;
  }
}
