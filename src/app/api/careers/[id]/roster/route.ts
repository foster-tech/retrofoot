import { PlayerPosition } from "@/generated/prisma/client";
import { authenticatedUserId } from "@/features/auth/session";
import { listRoster, SquadRuleError } from "@/features/squad/service";
import { getDatabaseClient } from "@/infrastructure/database/client";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const userId = await authenticatedUserId(request.headers);
  if (!userId) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const { id } = await context.params;
  const url = new URL(request.url);
  const rawPosition = url.searchParams.get("position");
  const position = Object.values(PlayerPosition).includes(rawPosition as PlayerPosition)
    ? (rawPosition as PlayerPosition)
    : undefined;
  try {
    const database = getDatabaseClient();
    const players = await listRoster(
      database,
      userId,
      id,
      position,
      url.searchParams.get("sort") === "name" ? "name" : "overall",
    );
    const season = await database.season.findFirst({ where: { gameId: id, status: "ACTIVE" }, orderBy: { sequence: "desc" } });
    return Response.json({ players: players.map((player) => ({
      ...player, salaryCents: player.salaryCents.toString(), age: (season?.year ?? 2027) - player.birthDate.getUTCFullYear(),
    })) });
  } catch (error) {
    if (error instanceof SquadRuleError) return Response.json({ error: "NOT_FOUND" }, { status: 404 });
    throw error;
  }
}
