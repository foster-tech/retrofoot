import assert from "node:assert/strict";
import { test } from "node:test";

import { permitsGameOrigin, readGameJson } from "../../src/features/careers/write-request";

const url = "https://retrofoot.test/api/careers";

test("permite a origem pública da aplicação e rejeita uma origem externa", () => {
  assert.equal(permitsGameOrigin(new Request(url), url), true);
  assert.equal(permitsGameOrigin(new Request(url, { headers: { Origin: "https://retrofoot.test" } }), url), true);
  assert.equal(permitsGameOrigin(new Request(url, { headers: { Origin: "https://outra-origem.invalid" } }), url), false);
  assert.equal(permitsGameOrigin(new Request(url, { headers: { "Sec-Fetch-Site": "cross-site" } }), url), false);
});

test("aceita JSON válido e limita o tipo e o tamanho do corpo", async () => {
  const body = JSON.stringify({ name: "Minha carreira" });
  const request = (data: string, contentType: string) =>
    new Request(url, { method: "POST", body: data, headers: { "Content-Type": contentType } });
  const result = await readGameJson(request(body, "application/json; charset=utf-8"));
  assert.deepEqual(result, { value: { name: "Minha carreira" } });
  for (const [payload, type, status] of [
    [body, "text/plain", 415],
    [JSON.stringify("á".repeat(9_000)), "application/json", 413],
    ["{", "application/json", 400],
  ] as const) {
    const rejected = await readGameJson(request(payload, type));
    assert.ok(rejected instanceof Response);
    assert.equal(rejected.status, status);
  }
});
