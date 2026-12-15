import assert from "node:assert/strict";
import { test } from "node:test";

import { maximumCareers } from "../../src/features/careers/service";

test("limits each account to three careers by default", () => {
  assert.equal(maximumCareers(undefined), 3);
  assert.equal(maximumCareers("5"), 5);
  assert.equal(maximumCareers("0"), 3);
  assert.equal(maximumCareers("invalid"), 3);
});
