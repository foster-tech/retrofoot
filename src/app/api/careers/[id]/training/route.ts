import { authenticatedUserId } from "@/features/auth/session";
import { applyTraining, SquadRuleError } from "@/features/squad/service";
import { trainingSchema } from "@/features/squad/validation";
import { getDatabaseClient } from "@/infrastructure/database/client";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const userId = await authenticatedUserId(request.headers);
  if (!userId) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = trainingSchema.safeParse(await request.json());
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
