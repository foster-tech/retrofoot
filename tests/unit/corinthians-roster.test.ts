import assert from "node:assert/strict";
import { test } from "node:test";

import { corinthians2026Roster, rosterOverrideForClub } from "../../src/domain/catalog/corinthians-roster";

test("loads the complete validated Corinthians roster", () => {
  assert.equal(corinthians2026Roster.length, 26);
  assert.equal(new Set(corinthians2026Roster.map(({ name }) => name)).size, 26);
  assert.equal(new Set(corinthians2026Roster.map(({ shirtNumber }) => shirtNumber)).size, 26);
  assert.deepEqual(corinthians2026Roster.find(({ name }) => name === "Hugo Souza"), {
    name: "Hugo Souza", shirtNumber: 1, birthDate: "1999-01-31", position: "GOALKEEPER", overall: 79, potential: 85,
  });
  assert.deepEqual(corinthians2026Roster.find(({ name }) => name === "Yuri Alberto"), {
    name: "Yuri Alberto", shirtNumber: 9, birthDate: "2001-03-18", position: "FORWARD", overall: 78, potential: 84,
  });
  assert.equal(corinthians2026Roster.some(({ name }) => name === "Pedro Raul"), false);
});

test("applies the override only to a Corinthians catalog club", () => {
  assert.equal(rosterOverrideForClub({ clubId: "real-corinthians", name: "Corinthians", shortName: "COR" })?.length, 26);
  assert.equal(rosterOverrideForClub({ clubId: "real-outro", name: "Outro Clube", shortName: "OUT" }), undefined);
});
