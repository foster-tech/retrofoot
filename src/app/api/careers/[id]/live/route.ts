import { LiveRoundError, updateLiveRound } from "@/features/careers/live-round";
import { liveRoundActionSchema } from "@/features/careers/validation";
import { authorizeGameWrite, readGameJson } from "@/features/careers/write-request";
import { getDatabaseClient } from "@/infrastructure/database/client";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const userId = await authorizeGameWrite(request);
  if (userId instanceof Response) return userId;
  const input = await readGameJson(request);
  if (input instanceof Response) return input;
  const parsed = liveRoundActionSchema.safeParse(input.value);
  if (!parsed.success) return Response.json({ error: "INVALID_INPUT" }, { status: 400 });

  try {
    const { id } = await context.params;
    return Response.json(await updateLiveRound(getDatabaseClient(), userId, id, parsed.data));
  } catch (error) {
    if (error instanceof LiveRoundError) {
      const status = error.code === "NOT_FOUND" || error.code === "NO_LIVE_ROUND" ? 404 : 409;
      return Response.json({ error: error.code, message: error.message }, { status });
    }
    throw error;
  }
}
