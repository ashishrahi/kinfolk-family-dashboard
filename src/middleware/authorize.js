import { ApiError } from "@/errors/api-error";

export function requireRole(membership, allowedRoles) {
  if (!membership || !allowedRoles.includes(membership.role)) {
    throw new ApiError(403, "You do not have permission to perform this action", "FORBIDDEN");
  }
  return membership;
}
