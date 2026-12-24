import "server-only";
import { AuthError } from "./session";

export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (!origin) throw new AuthError(403, "Cross-site request rejected");

  let requestOrigin: string;
  try {
    requestOrigin = new URL(request.url).origin;
  } catch {
    throw new AuthError(403, "Cross-site request rejected");
  }
  if (origin !== requestOrigin) {
    throw new AuthError(403, "Cross-site request rejected");
  }
}
