import assert from "node:assert/strict";
import { test } from "node:test";

import { readCareerClubDetails } from "../../src/features/careers/club-details";

test("expõe o elenco adversário somente dentro da carreira do usuário", async () => {
  let where: unknown;
  const database = {
    game: {
      findFirst: async (query: { where: unknown }) => {
        where = query.where;
        return {
          seasons: [{ year: 2030 }],
          clubs: [{
            id: "rival", name: "Rival FC", shortName: "RFC", currentDivision: "B",
            stadiumCapacity: 18_000, reputation: 61,
            players: [{
              id: "player", firstName: "João", lastName: "Teste",
              birthDate: new Date("2005-01-01T00:00:00.000Z"), position: "MIDFIELDER",
              shirtNumber: 8, overall: 70, potential: 78, fitness: 88, morale: 64, status: "AVAILABLE",
            }],
          }],
        };
      },
    },
  } as never;

  const details = await readCareerClubDetails(database, "user", "game", "rival");
  assert.deepEqual(where, { id: "game", userId: "user" });
  assert.equal(details?.club.name, "Rival FC");
  assert.deepEqual(details?.players[0], {
    id: "player", name: "João Teste", age: 25, position: "MIDFIELDER", shirtNumber: 8,
    overall: 70, potential: 78, fitness: 88, morale: 64, status: "AVAILABLE",
  });
});
