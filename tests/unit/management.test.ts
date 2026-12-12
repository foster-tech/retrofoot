import assert from "node:assert/strict";
import { test } from "node:test";

import {
  evolvePlayer, marketIsOpen, matchdayGate, nextMatchday, nextStadiumExpansion, payWages, reputationForDivision,
  seasonReputation,
} from "../../src/domain/management/rules";

test("uses the competitive calendar for transfer windows and carries unpaid cents forward", () => {
  const start = 6;
  const open = Array.from({ length: 48 }, (_, index) => nextMatchday(start - 1 + index, start)).filter(marketIsOpen);
  assert.deepEqual(open, [1, 2, 3, 4, 25, 26, 27, 28]);
  assert.deepEqual(payWages(12_345n, 10_000n, 5_000n), { due: 15_000n, paid: 12_345n, arrears: 2_655n });
  assert.deepEqual(payWages(20_000n, 10_000n, 2_655n), { due: 12_655n, paid: 12_655n, arrears: 0n });
});

test("keeps attributes bounded and rewards a promotion with coaching reputation", () => {
  assert.equal(evolvePlayer(66, 67, 19, 80), 67);
  assert.equal(evolvePlayer(1, 70, 36, 40), 0);
  assert.ok(seasonReputation(25, 1, 64, true, false) >= reputationForDivision.C);
  assert.ok(seasonReputation(25, 64, 64, false, true) < reputationForDivision.D);
});

test("prices stadium expansions and limits ticket revenue to its capacity", () => {
  assert.deepEqual(nextStadiumExpansion(10_000), {
    addedSeats: 5_000,
    costCents: 550_000_000n,
    nextCapacity: 15_000,
  });
  assert.equal(nextStadiumExpansion(80_000), null);
  assert.deepEqual(matchdayGate(10_000, 50, 50), { attendance: 7_200, revenueCents: 21_600_000n });
});
