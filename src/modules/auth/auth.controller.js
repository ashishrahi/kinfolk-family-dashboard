import { cookies } from "next/headers";
import { AUTH_COOKIE_NAME, AUTH_SESSION_SECONDS } from "@/config/constants";
import { ApiError } from "@/errors/api-error";
import { getEnv } from "@/lib/env";
import { authenticate } from "@/middleware/authenticate";
import { assertSameOrigin } from "@/middleware/origin";
import { enforceRateLimit } from "@/middleware/rate-limit";
import { readJsonBody } from "@/middleware/validate-request";
import { successResponse } from "@/utils/api-response";
import { loginSchema, registerSchema } from "@/modules/auth/auth.validation";
import * as authService from "@/modules/auth/auth.service";

function cookieOptions(maxAge) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  };
}

async function setSessionCookie(token) {
  const cookieStore = await cookies();
  cookieStore.set(AUTH_COOKIE_NAME, token, cookieOptions(AUTH_SESSION_SECONDS));
}

export async function register(request) {
  assertSameOrigin(request);
  await enforceRateLimit(request, { action: "register", limit: 4, windowMs: 60 * 60 * 1000 });
  const values = await readJsonBody(request, registerSchema);
  const result = await authService.register(values);
  await setSessionCookie(result.token);
  return successResponse({ user: result.user, family: result.family }, "Account registered successfully", { status: 201 });
}

export async function login(request) {
  assertSameOrigin(request);
  await enforceRateLimit(request, { action: "login", limit: 10, windowMs: 15 * 60 * 1000 });
  const values = await readJsonBody(request, loginSchema);
  const result = await authService.login(values);
  await setSessionCookie(result.token);
  return successResponse({ user: result.user }, "Logged in successfully");
}

export async function logout(request) {
  assertSameOrigin(request);
  await authService.revokeCurrentSession(request);
  const cookieStore = await cookies();
  cookieStore.set(AUTH_COOKIE_NAME, "", { ...cookieOptions(0), expires: new Date(0) });
  return successResponse(null, "Logged out successfully");
}

export async function me(request) {
  const user = await authenticate(request);
  const families = await authService.getCurrentUserFamilies(user.id);
  if (!families.length) throw new ApiError(403, "User has no family membership", "FAMILY_ACCESS_DENIED");
  return successResponse({ user, families }, "Current user fetched successfully");
}
