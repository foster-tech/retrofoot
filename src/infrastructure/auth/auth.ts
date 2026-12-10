import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";

import type { PrismaClient } from "@/generated/prisma/client";
import { validateTrainerName } from "@/features/auth/validation";
import { getDatabaseClient } from "@/infrastructure/database/client";

import { sendPasswordResetEmail } from "./email";

type PasswordResetSender = (message: {
  recipient: string;
  resetUrl: string;
}) => Promise<void>;

type AuthServiceOptions = {
  database: PrismaClient;
  baseURL?: string;
  secret?: string;
  trustedOrigins?: string[];
  sendPasswordReset?: PasswordResetSender;
};

export function createAuthService({
  database,
  baseURL,
  secret,
  trustedOrigins = [],
  sendPasswordReset = sendPasswordResetEmail,
}: AuthServiceOptions) {
  return betterAuth({
    appName: "RetroFoot",
    baseURL,
    secret,
    trustedOrigins,
    database: prismaAdapter(database, {
      provider: "postgresql",
      transaction: true,
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 60 * 60,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        await sendPasswordReset({ recipient: user.email, resetUrl: url });
      },
    },
    user: {
      validateUserInfo: async ({ user }) => {
        const error = validateTrainerName(user.name);

        if (error) {
          return {
            error: "INVALID_TRAINER_NAME",
            errorDescription: error,
          };
        }
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      cookieCache: {
        enabled: true,
        maxAge: 60 * 5,
        strategy: "jwe",
      },
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 100,
    },
  });
}

type AuthService = ReturnType<typeof createAuthService>;

const globalForAuth = globalThis as typeof globalThis & {
  retrofootAuth?: AuthService;
};

function parseTrustedOrigins(value: string | undefined): string[] {
  return value
    ? value
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean)
    : [];
}

export function getAuthService(): AuthService {
  if (globalForAuth.retrofootAuth) {
    return globalForAuth.retrofootAuth;
  }

  const auth = createAuthService({
    database: getDatabaseClient(),
    baseURL: process.env.BETTER_AUTH_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    trustedOrigins: parseTrustedOrigins(process.env.BETTER_AUTH_TRUSTED_ORIGINS),
  });

  if (process.env.NODE_ENV !== "production") {
    globalForAuth.retrofootAuth = auth;
  }

  return auth;
}
