import { z } from "zod";

const common = {
  idempotencyKey: z.string().trim().min(8).max(120),
  name: z.string().trim().min(2).max(120),
};

export const createCareerSchema = z.discriminatedUnion("tier", [
  z.object({ ...common, tier: z.literal("FREE") }).strict(),
  z
    .object({ ...common, tier: z.literal("PREMIUM"), clubId: z.string().min(1) })
    .strict(),
]);

export const advanceCareerSchema = z
  .object({
    idempotencyKey: z.string().trim().min(8).max(120),
    expectedRound: z.number().int().nonnegative().optional(),
    expectedYear: z.number().int().positive().optional(),
  })
  .strict();
