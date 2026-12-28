import mongoose from "mongoose";
import { ZodError } from "zod";
import { ApiError } from "@/errors/api-error";

function validationDetails(issues) {
  return issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
}

export function toApiError(error) {
  if (error instanceof ApiError) return error;
  if (error instanceof ZodError) {
    return new ApiError(400, "Validation failed", "VALIDATION_ERROR", validationDetails(error.issues));
  }
  if (error instanceof mongoose.Error.ValidationError) {
    return new ApiError(400, "Validation failed", "VALIDATION_ERROR", validationDetails(
      Object.values(error.errors).map((item) => ({ path: item.path, message: item.message })),
    ));
  }
  if (error instanceof mongoose.Error.CastError) {
    return new ApiError(400, "Invalid resource identifier", "INVALID_ID");
  }
  if (error?.code === 11000) {
    if (error.keyPattern?.email || error.keyValue?.email) {
      return new ApiError(409, "An account with this email already exists", "EMAIL_ALREADY_EXISTS");
    }
    return new ApiError(409, "A record with these details already exists", "DUPLICATE_RECORD");
  }
  if (["MongoNetworkError", "MongoServerSelectionError", "MongooseServerSelectionError", "MongoTopologyClosedError"].includes(error?.name)) {
    return new ApiError(503, "Database service is unavailable", "DATABASE_UNAVAILABLE");
  }
  console.error("[api] unexpected error", error?.name || "Error");
  return new ApiError(500, "An unexpected error occurred", "INTERNAL_ERROR");
}

export function withApiError(handler) {
  return async function apiRoute(request, context) {
    try {
      const response = await handler(request, context);
      response.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
      return response;
    } catch (error) {
      const apiError = toApiError(error);
      return Response.json({
        success: false,
        message: apiError.message,
        code: apiError.code,
        ...(apiError.details ? { errors: apiError.details } : {}),
      }, {
        status: apiError.status,
        headers: {
          "Cache-Control": "private, no-store, max-age=0, must-revalidate",
          ...(apiError.code === "RATE_LIMITED" && apiError.details?.[0]?.retryAfter
            ? { "Retry-After": String(apiError.details[0].retryAfter) }
            : {}),
        },
      });
    }
  };
}
