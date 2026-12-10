import assert from "node:assert/strict";
import { after, test } from "node:test";

import { TacticalStyle, TrainingFocus } from "../../src/generated/prisma/client";
import { createCareer } from "../../src/features/careers/service";
import { applyTraining, listRoster, saveTactic } from "../../src/features/squad/service";
import { createDatabaseClient } from "../../src/infrastructure/database/client";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL must point to the disposable integration database.");
const database = createDatabaseClient(databaseUrl);
const email = "squad-flow@retrofoot.test";

after(async () => {
  await database.user.deleteMany({ where: { email } });
  await database.$disconnect();
});

test("persists a valid lineup and applies bounded training", async () => {
  const user = await database.user.create({ data: { email, name: "Squad Test" } });
  const game = await createCareer(
    database,
    user.id,
    { idempotencyKey: "squad-career-1", name: "Squad", tier: "FREE" },
    () => 0,
  );
  const players = await listRoster(database, user.id, game.id);
  assert.equal(players.length, 18);
  const take = (positions: string[], count: number) =>
    players.filter((player) => positions.includes(player.position)).slice(0, count).map((player) => player.id);
  const starters = [
    ...take(["GOALKEEPER"], 1),
    ...take(["RIGHT_BACK", "LEFT_BACK", "CENTER_BACK"], 4),
    ...take(["DEFENSIVE_MIDFIELDER", "MIDFIELDER", "ATTACKING_MIDFIELDER"], 4),
    ...take(["WINGER", "FORWARD"], 2),
  ];
  const reserves = players.map((player) => player.id).filter((id) => !starters.includes(id)).slice(0, 5);
  const tactic = await saveTactic(database, user.id, game.id, {
    formation: "4-4-2",
    pressing: 50,
    reserves,
    starters,
    style: TacticalStyle.BALANCED,
    tempo: 50,
  });
  assert.equal(tactic.starters.length, 11);
  await applyTraining(database, user.id, game.id, TrainingFocus.FITNESS);
  const trained = await listRoster(database, user.id, game.id);
  assert.ok(trained.every((player) => player.fitness >= 0 && player.fitness <= 100));
});
