import assert from "node:assert/strict";
import { after, test } from "node:test";

import { Entitlement } from "../../src/generated/prisma/client";
import {
  advanceCareerRound,
  CareerRuleError,
  createCareer,
  listCareers,
} from "../../src/features/careers/service";
import { createDatabaseClient } from "../../src/infrastructure/database/client";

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
  const first = await createCareer(database, user.id, input, () => 0);
  const retry = await createCareer(database, user.id, input, () => 0.9);
  assert.equal(retry.id, first.id);

  const listed = await listCareers(database, user.id);
  assert.equal(listed[0]?.club?.currentDivision, "D");
  const advance = await advanceCareerRound(database, user.id, first.id, "advance-round-1");
  const advanceRetry = await advanceCareerRound(database, user.id, first.id, "advance-round-1");
  assert.equal(advance.resultingRound, 1);
  assert.equal(advanceRetry.resultingRound, 1);

  await assert.rejects(
    createCareer(database, user.id, {
      clubId: "not-allowed",
      idempotencyKey: "premium-denied-1",
      name: "Premium Test",
      tier: "PREMIUM",
    }),
    (error: unknown) => error instanceof CareerRuleError && error.code === "FORBIDDEN",
  );
});
