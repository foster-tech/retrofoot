import assert from "node:assert/strict";
import { test } from "node:test";

import {
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from "../../src/features/auth/validation";

test("normalizes email and trainer name during sign up", () => {
  const result = signUpSchema.parse({
    name: "  Ana Treinadora  ",
    email: "  ANA@EXAMPLE.COM  ",
    password: "uma-senha-segura",
  });

  assert.deepEqual(result, {
    name: "Ana Treinadora",
    email: "ana@example.com",
    password: "uma-senha-segura",
  });
});

test("rejects invalid account input", () => {
  assert.equal(
    signUpSchema.safeParse({
      name: "A",
      email: "invalid",
      password: "short",
    }).success,
    false,
  );
  assert.equal(signInSchema.safeParse({ email: "invalid", password: "" }).success, false);
});

test("requires matching passwords during reset", () => {
  const result = resetPasswordSchema.safeParse({
    password: "uma-senha-segura",
    passwordConfirmation: "outra-senha-segura",
  });

  assert.equal(result.success, false);
});
