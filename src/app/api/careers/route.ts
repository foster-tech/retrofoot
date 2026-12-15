import { authenticatedUserId } from "@/features/auth/session";
import { canCreatePremiumCareer, premiumTestModeEnabled } from "@/features/billing/premium-access";
import { createCareer, CareerRuleError, deleteCareer, listCareers, maximumCareers } from "@/features/careers/service";
import { createCareerSchema, deleteCareerSchema } from "@/features/careers/validation";
import { authorizeGameWrite, readGameJson } from "@/features/careers/write-request";
import { getDatabaseClient } from "@/infrastructure/database/client";

export async function GET(request: Request) {
  const userId = await authenticatedUserId(request.headers);
  if (!userId) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const database = getDatabaseClient();
  const [careers, user] = await Promise.all([
    listCareers(database, userId),
    database.user.findUnique({ where: { id: userId }, select: { entitlement: true } }),
  ]);
  const entitlement = user?.entitlement ?? "FREE";
  const premiumTestMode = premiumTestModeEnabled();
  return Response.json({
    careers,
    activeCareerCount: careers.filter(({ status }) => status === "ACTIVE").length,
    careerLimit: maximumCareers(),
    entitlement,
    premiumAccess: canCreatePremiumCareer(entitlement, premiumTestMode),
    premiumTestMode,
  });
}

export async function DELETE(request: Request) {
  const userId = await authorizeGameWrite(request);
  if (userId instanceof Response) return userId;
  const input = await readGameJson(request);
  if (input instanceof Response) return input;
  const parsed = deleteCareerSchema.safeParse(input.value);
  if (!parsed.success) return Response.json({ error: "INVALID_INPUT" }, { status: 400 });

  try {
    return Response.json({ deleted: await deleteCareer(getDatabaseClient(), userId, parsed.data.id) });
  } catch (error) {
    if (error instanceof CareerRuleError) {
      return Response.json({ error: error.code }, { status: error.code === "NOT_FOUND" ? 404 : 409 });
    }
    throw error;
  }
}

export async function POST(request: Request) {
  const userId = await authorizeGameWrite(request);
  if (userId instanceof Response) return userId;
  const input = await readGameJson(request);
  if (input instanceof Response) return input;
  const parsed = createCareerSchema.safeParse(input.value);
  if (!parsed.success) return Response.json({ error: "INVALID_INPUT" }, { status: 400 });

  try {
    const career = await createCareer(getDatabaseClient(), userId, parsed.data);
    return Response.json({ career }, { status: 201 });
  } catch (error) {
    if (error instanceof CareerRuleError) {
      return Response.json({ error: error.code }, { status: error.code === "FORBIDDEN" ? 403 : 409 });
    }
    throw error;
  }
}
