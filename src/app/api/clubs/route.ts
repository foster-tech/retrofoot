import { CATALOG_YEAR, newCareerCatalogVersion } from "@/domain/catalog";
import { authenticatedUserId } from "@/features/auth/session";
import { getDatabaseClient } from "@/infrastructure/database/client";

export async function GET(request: Request) {
  const userId = await authenticatedUserId(request.headers);
  if (!userId) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });

  const clubs = await getDatabaseClient().clubSeason.findMany({
    where: { year: CATALOG_YEAR, catalogVersion: newCareerCatalogVersion(), reserve: false },
    include: { club: true },
    orderBy: [{ division: "asc" }, { ranking: "asc" }],
  });
  return Response.json({
    clubs: clubs.map(({ club, division }) => ({ id: club.id, name: club.name, division })),
  });
}
