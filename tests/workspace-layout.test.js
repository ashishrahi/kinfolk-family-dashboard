import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((path) => { throw new Error(`NEXT_REDIRECT:${path}`); }),
}));
vi.mock("@/middleware/authenticate", () => ({ authenticate: vi.fn() }));

import { redirect } from "next/navigation";
import { ApiError } from "@/errors/api-error";
import { authenticate } from "@/middleware/authenticate";
import { requireWorkspaceAuthentication } from "@/middleware/require-workspace-authentication";

const cookieStore = { get: vi.fn() };

afterEach(() => {
  vi.clearAllMocks();
});

describe("workspace route authentication", () => {
  it("redirects unauthenticated page requests to login", async () => {
    authenticate.mockRejectedValue(new ApiError(401, "Authentication required", "UNAUTHENTICATED"));

    await expect(requireWorkspaceAuthentication(cookieStore)).rejects.toThrow("NEXT_REDIRECT:/login");

    expect(authenticate).toHaveBeenCalledWith({ cookies: cookieStore });
    expect(redirect).toHaveBeenCalledWith("/login");
  });

  it("does not convert authorization or infrastructure failures into login redirects", async () => {
    const error = new ApiError(403, "Forbidden", "FORBIDDEN");
    authenticate.mockRejectedValue(error);

    await expect(requireWorkspaceAuthentication(cookieStore)).rejects.toBe(error);

    expect(redirect).not.toHaveBeenCalled();
  });
});
