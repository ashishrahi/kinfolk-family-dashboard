import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/middleware/rate-limit", () => ({ enforceRateLimit: vi.fn() }));
vi.mock("@/modules/auth/auth.service", () => ({
  getCurrentUserFamilies: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  revokeCurrentSession: vi.fn(),
}));

import { cookies } from "next/headers";
import * as authService from "@/modules/auth/auth.service";
import { AUTH_COOKIE_NAME, AUTH_SESSION_SECONDS } from "@/config/constants";
import { ApiError } from "@/errors/api-error";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { POST as registerPost } from "@/app/api/auth/register/route";

const cookieStore = { set: vi.fn() };

function authRequest(path, payload) {
  return new Request(`http://localhost:3000/api/auth/${path}`, {
    method: "POST",
    headers: {
      origin: "http://localhost:3000",
      "content-type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

beforeEach(() => {
  vi.stubEnv("APP_URL", "http://localhost:3000");
  vi.stubEnv("JWT_SECRET", "test-secret-that-is-at-least-thirty-two-characters");
  vi.stubEnv("MONGODB_URI", "mongodb://localhost/test");
  cookies.mockResolvedValue(cookieStore);
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("authentication API session cookies", () => {
  it("sets the HTTP-only session cookie after login", async () => {
    authService.login.mockResolvedValue({
      user: { id: "user-id", name: "Riya Sharma", email: "riya@example.com" },
      token: "signed-session-token",
    });

    const response = await loginPost(authRequest("login", {
      email: "riya@example.com",
      password: "correct-test-password",
    }));

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(cookieStore.set).toHaveBeenCalledWith(
      AUTH_COOKIE_NAME,
      "signed-session-token",
      expect.objectContaining({
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: AUTH_SESSION_SECONDS,
      }),
    );
  });

  it("returns registration errors as clear API messages", async () => {
    authService.register.mockRejectedValue(new ApiError(
      409,
      "An account with this email already exists",
      "EMAIL_ALREADY_EXISTS",
    ));

    const response = await registerPost(authRequest("register", {
      name: "Riya Sharma",
      email: "riya@example.com",
      password: "correct-test-password",
    }));

    expect(response.status).toBe(409);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      code: "EMAIL_ALREADY_EXISTS",
      message: "An account with this email already exists",
    });
  });

  it("clears the session cookie during logout", async () => {
    const response = await logoutPost(new Request("http://localhost:3000/api/auth/logout", {
      method: "POST",
    }));

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(authService.revokeCurrentSession).toHaveBeenCalledOnce();
    expect(cookieStore.set).toHaveBeenCalledWith(
      AUTH_COOKIE_NAME,
      "",
      expect.objectContaining({
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 0,
        expires: new Date(0),
      }),
    );
  });
});
