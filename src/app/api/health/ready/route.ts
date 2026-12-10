import { connection } from "next/server";

import { getDatabaseClient } from "@/infrastructure/database/client";

export async function GET() {
  await connection();
  const headers = { "Cache-Control": "no-store" };
  try {
    await getDatabaseClient().$queryRaw`SELECT 1`;
    return Response.json({ status: "ready" }, { headers });
  } catch {
    console.error(JSON.stringify({ event: "readiness_failed", dependency: "database" }));
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  }
}
