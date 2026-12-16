import assert from "node:assert/strict";
import { test } from "node:test";

import {
  chanceCreationFactor,
  homePossessionShare,
  possessionControl,
} from "../../src/domain/simulation/possession";
import type { MatchPlayer } from "../../src/domain/simulation/lineups";

const balanced = { pressing: 50, style: "BALANCED", tempo: 50 } as const;
type ControlPlayer = { position: MatchPlayer["position"]; rating: number };

test("calcula o controle pelo setor, pela tática e pelo mando", () => {
  const midfield: ControlPlayer[] = [
    { position: "GOALKEEPER", rating: 65 },
    ...Array.from({ length: 4 }, () => ({ position: "CENTER_BACK" as const, rating: 65 })),
    ...Array.from({ length: 5 }, () => ({ position: "MIDFIELDER" as const, rating: 65 })),
    { position: "FORWARD", rating: 65 },
  ];
  const direct: ControlPlayer[] = [
    { position: "GOALKEEPER", rating: 65 },
    ...Array.from({ length: 5 }, () => ({ position: "CENTER_BACK" as const, rating: 65 })),
    ...Array.from({ length: 3 }, () => ({ position: "MIDFIELDER" as const, rating: 65 })),
    ...Array.from({ length: 2 }, () => ({ position: "FORWARD" as const, rating: 65 })),
  ];
  const midfieldControl = possessionControl(midfield, balanced, true);
  const directControl = possessionControl(direct, balanced);
  assert.ok(midfieldControl > directControl);
  assert.ok(homePossessionShare(midfieldControl, directControl) > 0.5);
});

test("menos posse ainda permite criar pelo contra-ataque", () => {
  const share = 0.35;
  const balancedFactor = chanceCreationFactor(share, balanced);
  const counterFactor = chanceCreationFactor(share, { ...balanced, style: "COUNTER_ATTACK" });
  assert.ok(counterFactor > balancedFactor);
  assert.ok(counterFactor > 0.85);
});
