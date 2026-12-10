import type { PrismaClient } from "@/generated/prisma/client";

export const mutationWindowSeconds = 60;
export const maximumGameWrites = 60;

export async function consumeGameWrite(database: PrismaClient, userId: string, now = new Date()) {
  const expired = new Date(now.getTime() - mutationWindowSeconds * 1_000);
  const result = await database.$queryRaw<{ user_id: string }[]>`
    INSERT INTO game_write_quotas (user_id, window_started_at, attempts)
    VALUES (${userId}, ${now}::timestamptz, 1)
    ON CONFLICT (user_id) DO UPDATE SET
      window_started_at = CASE WHEN game_write_quotas.window_started_at <= ${expired}::timestamptz
        THEN excluded.window_started_at ELSE game_write_quotas.window_started_at END,
      attempts = CASE WHEN game_write_quotas.window_started_at <= ${expired}::timestamptz
        THEN 1 ELSE game_write_quotas.attempts + 1 END
    WHERE game_write_quotas.window_started_at <= ${expired}::timestamptz OR game_write_quotas.attempts < ${maximumGameWrites}::integer
    RETURNING user_id
  `;
  return result.length === 1;
}
