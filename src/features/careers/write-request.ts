import { authenticatedUserId } from "@/features/auth/session";
import { getDatabaseClient } from "@/infrastructure/database/client";

import { consumeGameWrite, mutationWindowSeconds } from "./write-quota";

const maximumJsonBytes = 16 * 1024;

export function permitsGameOrigin(request: Request, publicUrl = process.env.BETTER_AUTH_URL) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  if (origin === null) return true;
  try {
    return new URL(origin).origin === new URL(publicUrl || request.url).origin;
  } catch {
    return false;
  }
}

export async function authorizeGameWrite(request: Request) {
  if (!permitsGameOrigin(request)) return Response.json({ error: "INVALID_ORIGIN" }, { status: 403 });
  const userId = await authenticatedUserId(request.headers);
  if (!userId) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  if (!await consumeGameWrite(getDatabaseClient(), userId)) {
    return Response.json({ error: "RATE_LIMITED" }, { status: 429, headers: { "Retry-After": String(mutationWindowSeconds) } });
  }
  return userId;
}

export async function readGameJson(request: Request): Promise<{ value: unknown } | Response> {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return Response.json({ error: "EXPECTED_JSON" }, { status: 415 });
  }
  const tooLarge = () => Response.json({ error: "BODY_TOO_LARGE" }, { status: 413 });
  if (Number(request.headers.get("content-length")) > maximumJsonBytes) return tooLarge();
  const reader = request.body?.getReader();
  if (!reader) return Response.json({ error: "INVALID_INPUT" }, { status: 400 });
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > maximumJsonBytes) {
        await reader.cancel().catch(() => null);
        return tooLarge();
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    return { value: JSON.parse(text + decoder.decode()) as unknown };
  } catch {
    return Response.json({ error: "INVALID_INPUT" }, { status: 400 });
  } finally {
    reader.releaseLock();
  }
}
