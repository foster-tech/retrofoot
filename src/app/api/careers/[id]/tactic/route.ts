import { authenticatedUserId } from "@/features/auth/session";
import { authorizeGameWrite, readGameJson } from "@/features/careers/write-request";
import { saveTactic, SquadRuleError } from "@/features/squad/service";
import { tacticSchema } from "@/features/squad/validation";
import { getDatabaseClient } from "@/infrastructure/database/client";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const userId = await authenticatedUserId(request.headers);
  if (!userId) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { id } = await context.params;
  const game = await getDatabaseClient().game.findFirst({ where: { id, userId }, select: { tactic: true } });
  return game ? Response.json(game) : Response.json({ error: "NOT_FOUND" }, { status: 404 });
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const userId = await authorizeGameWrite(request);
  if (userId instanceof Response) return userId;
  const input = await readGameJson(request);
  if (input instanceof Response) return input;
  const parsed = tacticSchema.safeParse(input.value);
  if (!parsed.success) return Response.json({ error: "INVALID_INPUT" }, { status: 400 });
  try {
    const { id } = await context.params;
    return Response.json({ tactic: await saveTactic(getDatabaseClient(), userId, id, parsed.data) });
  } catch (error) {
    if (error instanceof SquadRuleError) return Response.json({ error: error.message }, { status: 409 });
    throw error;
  }
}
