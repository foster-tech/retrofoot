import { authenticatedUserId } from "@/features/auth/session";
import { advanceCareerRound, CareerRuleError } from "@/features/careers/service";
import { advanceCareerSchema } from "@/features/careers/validation";
import { getDatabaseClient } from "@/infrastructure/database/client";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const userId = await authenticatedUserId(request.headers);
  if (!userId) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = advanceCareerSchema.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: "INVALID_INPUT" }, { status: 400 });

  try {
    const { id } = await context.params;
    const result = await advanceCareerRound(
      getDatabaseClient(),
      userId,
      id,
      parsed.data.idempotencyKey,
    );
    return Response.json(result);
  } catch (error) {
    if (error instanceof CareerRuleError) {
      return Response.json({ error: error.code }, { status: 404 });
    }
    throw error;
  }
}
