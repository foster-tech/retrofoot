import { authenticatedUserId } from "@/features/auth/session";
import { readCareerClubDetails } from "@/features/careers/club-details";
import { getDatabaseClient } from "@/infrastructure/database/client";

type RouteContext = { params: Promise<{ clubId: string; id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const userId = await authenticatedUserId(request.headers);
  if (!userId) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { clubId, id } = await context.params;
  const details = await readCareerClubDetails(getDatabaseClient(), userId, id, clubId);
  return details
    ? Response.json(details)
    : Response.json({ error: "NOT_FOUND" }, { status: 404 });
}
