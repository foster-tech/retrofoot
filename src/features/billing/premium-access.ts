type Entitlement = "FREE" | "PREMIUM";

export function premiumTestModeEnabled(value = process.env.PREMIUM_TEST_MODE) {
  return value === "true";
}

export function canCreatePremiumCareer(
  entitlement: Entitlement,
  testMode = premiumTestModeEnabled(),
) {
  return entitlement === "PREMIUM" || testMode;
}
