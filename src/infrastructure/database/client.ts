import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "@/generated/prisma/client";

const globalForDatabase = globalThis as typeof globalThis & {
  retrofootDatabase?: PrismaClient;
};

export function createDatabaseClient(connectionString: string): PrismaClient {
  const adapter = new PrismaPg({ connectionString });

  return new PrismaClient({ adapter });
}

export function getDatabaseClient(): PrismaClient {
  if (globalForDatabase.retrofootDatabase) {
    return globalForDatabase.retrofootDatabase;
  }

  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL must be configured before accessing the database.");
  }

  const database = createDatabaseClient(connectionString);

  if (process.env.NODE_ENV !== "production") {
    globalForDatabase.retrofootDatabase = database;
  }

  return database;
}
