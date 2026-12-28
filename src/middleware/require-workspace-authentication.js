import { redirect } from "next/navigation";
import { ApiError } from "@/errors/api-error";
import { authenticate } from "@/middleware/authenticate";

export async function requireWorkspaceAuthentication(cookieStore) {
  try {
    return await authenticate({ cookies: cookieStore });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/login");
    throw error;
  }
}
