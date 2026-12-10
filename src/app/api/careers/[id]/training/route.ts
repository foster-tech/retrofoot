import { authorizeGameWrite, readGameJson } from "@/features/careers/write-request";
import { applyTraining, SquadRuleError } from "@/features/squad/service";
import { trainingSchema } from "@/features/squad/validation";
import { getDatabaseClient } from "@/infrastructure/database/client";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const userId = await authorizeGameWrite(request);
  if (userId instanceof Response) return userId;
  const input = await readGameJson(request);
  if (input instanceof Response) return input;
  const parsed = trainingSchema.safeParse(input.value);
  if (!parsed.success) return Response.json({ error: "INVALID_INPUT" }, { status: 400 });
  try {
    const { id } = await context.params;
    await applyTraining(getDatabaseClient(), userId, id, parsed.data.focus);
    return Response.json({ trained: true });
  } catch (error) {
    if (error instanceof SquadRuleError) return Response.json({ error: "NOT_FOUND" }, { status: 404 });
    throw error;
  }
}
