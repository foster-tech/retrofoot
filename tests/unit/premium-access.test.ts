import assert from "node:assert/strict";
import test from "node:test";

import { canCreatePremiumCareer, premiumTestModeEnabled } from "../../src/features/billing/premium-access";

test("libera carreira Premium pelo entitlement ou pelo modo temporário de testes", () => {
  assert.equal(canCreatePremiumCareer("PREMIUM", false), true);
  assert.equal(canCreatePremiumCareer("FREE", true), true);
  assert.equal(canCreatePremiumCareer("FREE", false), false);
});

test("ativa o modo de testes apenas com configuração explícita", () => {
  assert.equal(premiumTestModeEnabled("true"), true);
  assert.equal(premiumTestModeEnabled("false"), false);
  assert.equal(premiumTestModeEnabled("TRUE"), false);
  assert.equal(premiumTestModeEnabled(undefined), false);
});
