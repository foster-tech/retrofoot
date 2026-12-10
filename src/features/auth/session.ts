import { getAuthService } from "@/infrastructure/auth/auth";

export async function authenticatedUserId(headers: Headers): Promise<string | null> {
  const session = await getAuthService().api.getSession({ headers });
  return session?.user.id ?? null;
}
