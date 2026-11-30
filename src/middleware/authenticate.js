import { ApiError } from "@/errors/api-error";
import { AUTH_COOKIE_NAME } from "@/config/constants";
import { connectToDatabase } from "@/lib/mongodb";
import { getSessionUser } from "@/modules/auth/auth.service";

export async function authenticate(request) {
  if (!request.cookies.get(AUTH_COOKIE_NAME)?.value) {
    throw new ApiError(401, "Authentication required", "UNAUTHENTICATED");
  }
  await connectToDatabase();
  const user = await getSessionUser(request);
  if (!user) throw new ApiError(401, "Authentication required", "UNAUTHENTICATED");
  return user;
}
