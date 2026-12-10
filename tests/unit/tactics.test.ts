import assert from "node:assert/strict";
import { test } from "node:test";

import { tacticalModifiers } from "../../src/domain/simulation/tactics";

test("turns tactical instructions into bounded match modifiers", () => {
  assert.deepEqual(
    tacticalModifiers({ pressing: 70, style: "ATTACKING", tempo: 60 }),
    { attack: 9, defense: -2, fatigue: 2 },
  );
});
