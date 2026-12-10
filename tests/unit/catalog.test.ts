import assert from "node:assert/strict";
import { test } from "node:test";

import {
  CATALOG_VERSION,
  season2027Catalog,
  seasonRules2027,
  validateSeasonDefinition,
} from "../../src/domain/catalog";

test("provides the configured number of unique clubs per division", () => {
  const expectedCounts = {
    A: 20,
    B: 20,
    C: 20,
    D: 64,
  } as const;

  assert.equal(season2027Catalog.length, 124);
  assert.equal(new Set(season2027Catalog.map((club) => club.id)).size, 124);
  assert.equal(new Set(season2027Catalog.map((club) => club.slug)).size, 124);
  assert.equal(new Set(season2027Catalog.map((club) => club.name)).size, 124);

  for (const [division, expectedCount] of Object.entries(expectedCounts)) {
    const clubs = season2027Catalog.filter(
      (club) => club.division === division,
    );

    assert.equal(clubs.length, expectedCount);
    assert.deepEqual(
      clubs.map((club) => club.ranking),
      Array.from({ length: expectedCount }, (_, index) => index + 1),
    );
  }
});

test("marks every catalog entry and ruleset as fictional", () => {
  assert.equal(seasonRules2027.official, false);

  for (const club of season2027Catalog) {
    assert.equal(club.source, "RETROFOOT_FICTIONAL");
    assert.equal(club.catalogVersion, CATALOG_VERSION);
    assert.equal(club.year, seasonRules2027.year);
  }
});

test("keeps league and cup vacancies internally consistent", () => {
  assert.deepEqual(
    Object.fromEntries(
      Object.entries(seasonRules2027.leagues).map(([division, rules]) => [
        division,
        rules.participants,
      ]),
    ),
    { A: 20, B: 20, C: 20, D: 64 },
  );

  assert.equal(
    Object.values(seasonRules2027.cup.qualificationSlots).reduce(
      (total, slots) => total + slots,
      0,
    ),
    seasonRules2027.cup.participants,
  );

  assert.deepEqual(
    validateSeasonDefinition(season2027Catalog, seasonRules2027),
    [],
  );
});

test("reports duplicated clubs before import", () => {
  const duplicatedCatalog = [
    ...season2027Catalog,
    {
      ...season2027Catalog[0],
      id: "duplicate-club-id",
    },
  ];

  const errors = validateSeasonDefinition(duplicatedCatalog, seasonRules2027);

  assert.ok(errors.some((error) => error.includes("Duplicate club slug")));
  assert.ok(errors.some((error) => error.includes("Duplicate club name")));
});
