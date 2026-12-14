import assert from "node:assert/strict";
import test from "node:test";

import { filterMarketPlayers, marketPositionOptions } from "../../src/features/management/market-filter";

const players = [
  { id: "1", position: "Atacante" },
  { id: "2", position: "Volante" },
  { id: "3", position: "Atacante" },
];

test("filtra jogadores disponíveis pela posição", () => {
  assert.deepEqual(filterMarketPlayers(players, "Atacante").map(({ id }) => id), ["1", "3"]);
  assert.equal(filterMarketPlayers(players, "").length, players.length);
  assert.deepEqual(marketPositionOptions(players), ["Atacante", "Volante"]);
});
