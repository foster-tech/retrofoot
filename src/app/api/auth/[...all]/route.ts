import { getAuthService } from "@/infrastructure/auth/auth";

async function handler(request: Request): Promise<Response> {
  return getAuthService().handler(request);
}

export {
  handler as DELETE,
  handler as GET,
  handler as PATCH,
  handler as POST,
  handler as PUT,
};
