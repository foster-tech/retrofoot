import { authenticatedUserId } from "@/features/auth/session";
import { saveTactic, SquadRuleError } from "@/features/squad/service";
import { tacticSchema } from "@/features/squad/validation";
import { getDatabaseClient } from "@/infrastructure/database/client";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const userId = await authenticatedUserId(request.headers);
  if (!userId) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { id } = await context.params;
  const tactic = await getDatabaseClient().tactic.findFirst({ where: { gameId: id, game: { userId } } });
  return Response.json({ tactic });
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const userId = await authenticatedUserId(request.headers);
  if (!userId) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = tacticSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "INVALID_INPUT" }, { status: 400 });
  try {
    const { id } = await context.params;
    return Response.json({ tactic: await saveTactic(getDatabaseClient(), userId, id, parsed.data) });
  } catch (error) {
    if (error instanceof SquadRuleError) return Response.json({ error: error.message }, { status: 409 });
    throw error;
  }
}
