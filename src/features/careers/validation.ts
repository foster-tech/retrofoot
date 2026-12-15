import { z } from "zod";
import { formations } from "@/domain/simulation/lineups";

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

export const deleteCareerSchema = z.object({ id: z.string().trim().min(1).max(64) }).strict();

export const advanceCareerSchema = z
  .object({
    idempotencyKey: z.string().trim().min(8).max(120),
    expectedRound: z.number().int().nonnegative().optional(),
    expectedYear: z.number().int().positive().optional(),
    mode: z.enum(["LIVE", "QUICK"]).default("QUICK"),
  })
  .strict();

const expectedMinute = z.number().int().min(0).max(90);

export const liveRoundActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("TICK"), expectedMinute, minutes: z.number().int().min(1).max(8) }).strict(),
  z.object({ action: z.literal("RESUME"), expectedMinute }).strict(),
  z.object({
    action: z.literal("SUBSTITUTE"), expectedMinute,
    inPlayerId: z.string().min(1), outPlayerId: z.string().min(1).optional(),
  }).strict(),
  z.object({
    action: z.literal("TACTIC"), expectedMinute,
    formation: z.enum(formations),
    tactic: z.object({
      style: z.enum(["ATTACKING", "BALANCED", "COUNTER_ATTACK", "DEFENSIVE"]),
      pressing: z.number().int().min(0).max(100),
      tempo: z.number().int().min(0).max(100),
    }).strict(),
  }).strict(),
  z.object({ action: z.literal("PENALTY"), expectedMinute, playerId: z.string().min(1) }).strict(),
]);
