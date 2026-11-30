import { getEnv } from "@/lib/env";
import { ApiError } from "@/errors/api-error";

export function assertSameOrigin(request) {
  const { APP_URL } = getEnv();
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).origin === new URL(APP_URL).origin) return;
    } catch {
      throw new ApiError(403, "Cross-origin request rejected", "ORIGIN_REJECTED");
    }
    throw new ApiError(403, "Cross-origin request rejected", "ORIGIN_REJECTED");
  }
  if (!origin && request.headers.get("sec-fetch-site") === "cross-site") {
    throw new ApiError(403, "Cross-origin request rejected", "ORIGIN_REJECTED");
  }
}
