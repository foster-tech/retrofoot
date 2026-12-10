import { TacticalStyle, TrainingFocus } from "@/generated/prisma/client";
import { z } from "zod";

export const tacticSchema = z.object({
  formation: z.enum(["4-4-2", "4-3-3", "3-5-2"]),
  pressing: z.number().int().min(0).max(100),
  reserves: z.array(z.string()).max(12),
  starters: z.array(z.string()).length(11),
  style: z.enum(TacticalStyle),
  tempo: z.number().int().min(0).max(100),
});

export const trainingSchema = z.object({ focus: z.enum(TrainingFocus) });
