import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { expect, test } from "playwright/test";
import Stripe from "stripe";

const run = promisify(execFile);
const repository = fileURLToPath(new URL("../..", import.meta.url));

async function signUp(page, name) {
  await page.goto("/cadastro");
  await page.getByLabel("Nome de treinador").fill(name);
  await page.getByLabel("E-mail").fill(`treinador-${randomUUID()}@retrofoot.test`);
  await page.getByLabel("Senha (mínimo de 10 caracteres)").fill(`Teste-${randomUUID()}`);
  const response = page.waitForResponse((entry) => entry.url().endsWith("/api/auth/sign-up/email") && entry.request().method() === "POST");
  await page.getByRole("button", { name: "Criar conta", exact: true }).click();
  const signedUp = await response;
  expect(signedUp.status()).toBe(200);
  await expect(page).toHaveURL(/\/conta$/);
  await expect(page.getByText(name, { exact: true })).toBeVisible();
  return (await signedUp.json()).user.id;
}

async function createCareer(page, button) {
  const response = page.waitForResponse((entry) => entry.url().endsWith("/api/careers") && entry.request().method() === "POST");
  await page.getByRole("button", { name: button, exact: true }).click();
  const created = await response;
  expect(created.status()).toBe(201);
  await expect(page.getByRole("link", { name: "Abrir carreira" })).toBeVisible();
  return (await created.json()).career;
}

async function readCareer(page, careerId) {
  const response = await page.request.get("/api/careers");
  expect(response.status()).toBe(200);
  const { careers } = await response.json();
  const career = careers.find(({ id }) => id === careerId);
  expect(career).toBeDefined();
  return career;
}

test("o pacote de homologação serve a aplicação, os arquivos estáticos e a prontidão do banco", async ({ page, request }) => {
  for (const [path, status] of [["/api/health/live", "ok"], ["/api/health/ready", "ready"]]) {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    expect((await response.json()).status).toBe(status);
  }
  expect((await request.get("/images/retrofoot-stadium.webp")).status()).toBe(200);
  await page.goto("/entrar");
  await expect(page.getByRole("heading", { name: "Entrar", exact: true })).toBeVisible();
});

test("cria carreiras Free e Premium, isola contas e preserva a rodada e o histórico", async ({ baseURL, browser, page }) => {
  const freeUserId = await signUp(page, "Treinador Free");
  await expect(page.getByRole("combobox", { name: "Clube" })).toHaveCount(0);
  await page.getByLabel("Nome da carreira Free").fill("Minha Série D");
  const free = await createCareer(page, "Sortear clube e criar");
  expect(await readCareer(page, free.id)).toMatchObject({
    tier: "FREE", club: { currentDivision: "D" }, season: { year: 2027, currentRound: 0 },
  });
  const endpoint = `/api/careers/${free.id}/advance`;

  await test.step("simula a rodada e reabre a narração salva", async () => {
    await page.getByRole("link", { name: "Abrir carreira" }).click();
    await expect(page.getByRole("heading", { name: "Visão geral" })).toBeVisible();
    await page.getByRole("button", { name: "Simular rápido", exact: true }).click();
    await expect(page).toHaveURL(/\/partidas$/);
    await expect(page.getByText("Fim de jogo · 90′", { exact: true })).toBeVisible();
    expect((await readCareer(page, free.id)).season.currentRound).toBe(1);
    await page.reload();
    const result = page.getByRole("region", { name: /2027 · Rodada 1/ });
    await expect(result).toBeVisible();
    const selectedScore = result.locator("article strong");
    const score = await selectedScore.textContent();
    await result.getByRole("button", { name: "Rever narração" }).click();
    await result.getByRole("button", { name: "Ajustar time" }).click();
    const adjustments = page.getByRole("dialog", { name: "Ajustes durante o jogo" });
    await expect(adjustments).toBeVisible();
    await adjustments.getByRole("button", { name: "Fechar ajustes" }).click();
    await expect(adjustments).toBeHidden();
    await expect(result.getByRole("button", { name: "Continuar rodada" })).toBeVisible();
    await result.getByRole("button", { name: "Ver placar final" }).click();
    await expect(selectedScore).toHaveText(score ?? "");
    expect((await readCareer(page, free.id)).season.currentRound).toBe(1);
  });

  const premiumContext = await browser.newContext({ baseURL });
  try {
    const buyer = await premiumContext.newPage();
    const buyerId = await signUp(buyer, "Treinadora Premium");
    const api = premiumContext.request;
    const catalog = await api.get("/api/clubs");
    expect(catalog.status()).toBe(200);
    const { clubs } = await catalog.json();
    const selectedClub = clubs.find(({ division }) => division === "B");
    expect(selectedClub).toBeDefined();

    await test.step("aplica propriedade, entitlement e esquema de escrita no servidor", async () => {
      const usualCreate = { name: "Carreira de teste", idempotencyKey: randomUUID(), clubId: selectedClub.id };
      expect((await api.post("/api/careers", { data: { ...usualCreate, tier: "PREMIUM" } })).status()).toBe(403);
      expect((await api.post("/api/careers", { data: { ...usualCreate, tier: "FREE" } })).status()).toBe(400);
      expect((await api.get(endpoint)).status()).toBe(404);
      expect((await api.get(`/api/careers/${free.id}/tactic`)).status()).toBe(404);
      const data = { idempotencyKey: randomUUID(), expectedRound: 1, expectedYear: 2027 };
      expect((await api.post(endpoint, { data })).status()).toBe(404);
      expect((await page.request.post(endpoint, { data: { ...data, homeScore: 1 } })).status()).toBe(400);
      expect((await page.request.post(endpoint, { data, headers: { origin: "https://outra-origem.invalid" } })).status()).toBe(403);
      expect((await readCareer(page, free.id)).season.currentRound).toBe(1);
    });

    await test.step("recebe a cobrança de teste e respeita a escolha do clube Premium", async () => {
      const payload = JSON.stringify({
        id: `evt_${randomUUID()}`,
        object: "event",
        type: "checkout.session.completed",
        data: { object: { client_reference_id: buyerId, customer: `cus_${randomUUID()}`, payment_status: "paid" } },
      });
      const stripe = new Stripe(process.env.E2E_STRIPE_KEY);
      const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: process.env.E2E_WEBHOOK_SECRET });
      const send = () => api.post("/api/billing/webhook", {
        data: payload, headers: { "Content-Type": "application/json", "stripe-signature": signature },
      });
      const deliveries = await Promise.all([send(), send()]);
      expect(deliveries.map((response) => response.status())).toEqual([200, 200]);
      await buyer.reload();
      await buyer.getByLabel("Nome da carreira Premium").fill("Minha Série B");
      await expect(buyer.getByLabel("Divisão").locator("option")).toHaveText(["A", "B", "C", "D"]);
      await buyer.getByLabel("Divisão").selectOption("B");
      await buyer.getByLabel("Clube").selectOption(selectedClub.id);
      const premium = await createCareer(buyer, "Criar com clube escolhido");
      expect(await readCareer(buyer, premium.id)).toMatchObject({
        tier: "PREMIUM", club: { clubId: selectedClub.id, currentDivision: "B" },
      });
    });
  } finally {
    await premiumContext.close();
  }

  await test.step("fecha a temporada pelo navegador e reabre o histórico", async () => {
    await run(process.execPath, ["--import", "tsx", "tests/e2e/prepare-season.ts", free.id, freeUserId], {
      cwd: repository, timeout: 150_000,
    });
    await page.goto(`/carreiras/${free.id}/partidas`);
    await page.getByRole("button", { name: "Simular rapidamente", exact: true }).click();
    await expect(page.getByRole("button", { name: "Narrar rodada 1 de 2028", exact: true })).toBeVisible();
    expect((await readCareer(page, free.id)).season).toMatchObject({ year: 2028, currentRound: 0 });
    await page.getByRole("link", { name: "Competições", exact: true }).click();
    await expect(page.getByLabel("Temporada").locator("option")).toHaveText(["2028", "2027"]);
    await page.getByLabel("Temporada").selectOption("2027");
    await page.getByRole("button", { name: "Aplicar filtros" }).click();
    await expect(page.getByRole("heading", { name: /· 2027$/ })).toBeVisible();
  });
});
