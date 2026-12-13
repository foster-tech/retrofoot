import { authenticatedUserId } from "@/features/auth/session";
import { LiveRoundError, startLiveRound } from "@/features/careers/live-round";
import { advanceCareerRound, CareerRuleError, getLatestRound } from "@/features/careers/service";
import { advanceCareerSchema } from "@/features/careers/validation";
import { authorizeGameWrite, readGameJson } from "@/features/careers/write-request";
import { getDatabaseClient } from "@/infrastructure/database/client";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const userId = await authenticatedUserId(request.headers);
  if (!userId) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { id } = await context.params;
  try {
    return Response.json(await getLatestRound(getDatabaseClient(), userId, id));
  } catch (error) {
    if (error instanceof CareerRuleError) return Response.json({ error: error.code }, { status: 404 });
    throw error;
  }
}

export async function POST(
  request: Request,
  context: RouteContext,
) {
  const userId = await authorizeGameWrite(request);
  if (userId instanceof Response) return userId;
  const input = await readGameJson(request);
  if (input instanceof Response) return input;
  const parsed = advanceCareerSchema.safeParse(input.value);
  if (!parsed.success) return Response.json({ error: "INVALID_INPUT" }, { status: 400 });

  try {
    const { id } = await context.params;
    const result = parsed.data.mode === "LIVE"
      ? await startLiveRound(
        getDatabaseClient(), userId, id, parsed.data.idempotencyKey,
        parsed.data.expectedRound, parsed.data.expectedYear,
      )
      : await advanceCareerRound(
        getDatabaseClient(), userId, id, parsed.data.idempotencyKey,
        parsed.data.expectedRound, parsed.data.expectedYear,
      );
    return Response.json(result);
  } catch (error) {
    if (error instanceof LiveRoundError) {
      return Response.json({ error: error.code }, { status: error.code === "ROUND_CHANGED" ? 409 : 404 });
    }
    if (error instanceof CareerRuleError) {
      return Response.json({ error: error.code }, { status: error.code === "ROUND_CHANGED" ? 409 : 404 });
    }
    throw error;
  }
}
