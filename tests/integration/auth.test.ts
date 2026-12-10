import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { createAuthService } from "../../src/infrastructure/auth/auth";
import { createDatabaseClient } from "../../src/infrastructure/database/client";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL must point to the disposable integration database.");
}

const database = createDatabaseClient(databaseUrl);
const baseURL = "http://localhost:3000";
const email = "auth-flow@retrofoot.test";
const originalPassword = "senha-original-segura";
const newPassword = "senha-nova-bem-segura";
let resetUrl: string | undefined;

const auth = createAuthService({
  database,
  baseURL,
  secret: "integration-test-secret-with-at-least-32-characters",
  trustedOrigins: [baseURL],
  sendPasswordReset: async (message) => {
    resetUrl = message.resetUrl;
    assert.equal(message.recipient, email);
  },
});

function request(
  path: string,
  init: {
    body?: Record<string, unknown>;
    cookie?: string;
    method?: "GET" | "POST";
    redirect?: RequestRedirect;
  } = {},
): Request {
  const headers = new Headers({ Origin: baseURL });

  if (init.body) {
    headers.set("Content-Type", "application/json");
  }

  if (init.cookie) {
    headers.set("Cookie", init.cookie);
  }

  return new Request(`${baseURL}/api/auth${path}`, {
    body: init.body ? JSON.stringify(init.body) : undefined,
    headers,
    method: init.method ?? (init.body ? "POST" : "GET"),
    redirect: init.redirect,
  });
}

function cookieFrom(response: Response): string {
  const setCookie = response.headers.get("set-cookie");
  assert.ok(setCookie, "authentication response should set a session cookie");
  return setCookie.split(";", 1)[0] ?? "";
}

async function signIn(password: string): Promise<Response> {
  return auth.handler(
    request("/sign-in/email", {
      body: { email, password, rememberMe: true },
    }),
  );
}

before(async () => {
  await database.user.deleteMany({ where: { email } });
});

after(async () => {
  await database.user.deleteMany({ where: { email } });
  await database.$disconnect();
});

test("registers, authenticates and logs out a trainer", async () => {
  const signUpResponse = await auth.handler(
    request("/sign-up/email", {
      body: {
        callbackURL: "/conta",
        email,
        name: "Treinadora de Teste",
        password: originalPassword,
      },
    }),
  );

  assert.equal(signUpResponse.status, 200);
  const sessionCookie = cookieFrom(signUpResponse);

  const sessionResponse = await auth.handler(
    request("/get-session", { cookie: sessionCookie }),
  );
  const session = (await sessionResponse.json()) as {
    user: { email: string; name: string };
  };

  assert.equal(session.user.email, email);
  assert.equal(session.user.name, "Treinadora de Teste");

  const signOutResponse = await auth.handler(
    request("/sign-out", {
      body: {},
      cookie: sessionCookie,
    }),
  );

  assert.equal(signOutResponse.status, 200);

  const signedOutSession = await auth.handler(
    request("/get-session", { cookie: cookieFrom(signOutResponse) }),
  );
  assert.equal(await signedOutSession.json(), null);
});

test("rejects invalid trainer names at the server boundary", async () => {
  const response = await auth.handler(
    request("/sign-up/email", {
      body: {
        email: "invalid-name@retrofoot.test",
        name: "A",
        password: originalPassword,
      },
    }),
  );

  assert.equal(response.status, 403);
  assert.equal(
    await database.user.findUnique({
      where: { email: "invalid-name@retrofoot.test" },
    }),
    null,
  );
});

test("resets the password with a single-use token and revokes sessions", async () => {
  const signedIn = await signIn(originalPassword);
  assert.equal(signedIn.status, 200);
  const existingSession = cookieFrom(signedIn);

  const requestResetResponse = await auth.handler(
    request("/request-password-reset", {
      body: { email, redirectTo: "/redefinir-senha" },
    }),
  );

  assert.equal(requestResetResponse.status, 200);
  assert.ok(resetUrl);
  const resetToken = new URL(resetUrl).pathname.split("/").at(-1);
  assert.ok(resetToken);

  const resetResponse = await auth.handler(
    request("/reset-password", {
      body: { newPassword, token: resetToken },
    }),
  );

  assert.equal(resetResponse.status, 200);

  const reusedTokenResponse = await auth.handler(
    request("/reset-password", {
      body: { newPassword: originalPassword, token: resetToken },
    }),
  );
  assert.equal(reusedTokenResponse.status, 400);

  assert.equal((await signIn(originalPassword)).status, 401);
  assert.equal((await signIn(newPassword)).status, 200);

  const revokedSession = await auth.handler(
    request("/get-session", { cookie: existingSession }),
  );
  assert.equal(await revokedSession.json(), null);
});
