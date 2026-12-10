import { TacticalStyle, TrainingFocus } from "@/generated/prisma/client";
import { z } from "zod";
import { formations } from "@/domain/simulation/lineups";

export const tacticSchema = z.object({
  formation: z.enum(formations),
  pressing: z.number().int().min(0).max(100),
  reserves: z.array(z.string()).max(12),
  starters: z.array(z.string()).length(11),
  style: z.enum(TacticalStyle),
  tempo: z.number().int().min(0).max(100),
}).strict();

export const trainingSchema = z.object({ focus: z.enum(TrainingFocus) }).strict();
