import { DIVISIONS, type CatalogClub, type SeasonRules } from "./types";

const expectedDivisionCounts = {
  A: 20,
  B: 20,
  C: 20,
  D: 64,
} as const;

function findDuplicates(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();

  for (const value of values) {
    if (seen.has(value)) {
      duplicates.add(value);
    }

    seen.add(value);
  }

  return [...duplicates];
}

export function validateSeasonDefinition(
  clubs: readonly CatalogClub[],
  rules: SeasonRules,
): string[] {
  const errors: string[] = [];

  for (const [field, values] of [
    ["id", clubs.map((club) => club.id)],
    ["slug", clubs.map((club) => club.slug)],
    ["name", clubs.map((club) => club.name)],
  ] as const) {
    const duplicates = findDuplicates(values);

    if (duplicates.length > 0) {
      errors.push(`Duplicate club ${field}: ${duplicates.join(", ")}.`);
    }
  }

  for (const division of DIVISIONS) {
    const divisionClubs = clubs.filter((club) => club.division === division);
    const expectedCount = expectedDivisionCounts[division];

    if (divisionClubs.length !== expectedCount) {
      errors.push(
        `Division ${division} must contain ${expectedCount} clubs, received ${divisionClubs.length}.`,
      );
    }

    const rankings = divisionClubs.map((club) => club.ranking).sort((a, b) => a - b);
    const expectedRankings = Array.from(
      { length: expectedCount },
      (_, index) => index + 1,
    );

    if (rankings.join(",") !== expectedRankings.join(",")) {
      errors.push(`Division ${division} rankings must be contiguous and unique.`);
    }

    if (rules.leagues[division].participants !== expectedCount) {
      errors.push(`Division ${division} rules do not match the catalog size.`);
    }
  }

  for (const club of clubs) {
    if (club.year !== rules.year) {
      errors.push(`Club ${club.id} does not match rules year ${rules.year}.`);
    }

    if (club.source !== "RETROFOOT_FICTIONAL") {
      errors.push(`Club ${club.id} must be marked as fictional.`);
    }

    if (!/^[A-Z]{2}$/.test(club.stateCode)) {
      errors.push(`Club ${club.id} has an invalid state code.`);
    }
  }

  const cupSlots = Object.values(rules.cup.qualificationSlots).reduce(
    (total, slots) => total + slots,
    0,
  );

  if (cupSlots !== rules.cup.participants) {
    errors.push(
      `Cup qualification allocates ${cupSlots} slots for ${rules.cup.participants} participants.`,
    );
  }

  if (rules.official !== false) {
    errors.push("RetroFoot 2027 rules must be explicitly marked as unofficial.");
  }

  return errors;
}

export function assertValidSeasonDefinition(
  clubs: readonly CatalogClub[],
  rules: SeasonRules,
): void {
  const errors = validateSeasonDefinition(clubs, rules);

  if (errors.length > 0) {
    throw new Error(`Invalid season definition:\n- ${errors.join("\n- ")}`);
  }
}
