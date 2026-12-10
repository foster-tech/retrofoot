import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { getAuthService } from "@/infrastructure/auth/auth";

export type CurrentUser = {
  id: string;
  email: string;
  name: string;
};

export async function getCurrentUser(): Promise<CurrentUser> {
  "use cache: private";

  const session = await getAuthService().api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/entrar");
  }

  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
  };
}
