import { z } from "zod";
import { ApiError } from "@/errors/api-error";

const environmentSchema = z.object({
  MONGODB_URI: z.string().min(1).refine(
    (value) => value.startsWith("mongodb://") || value.startsWith("mongodb+srv://"),
    "MONGODB_URI must be a MongoDB connection URI",
  ),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  APP_URL: z.string().url(),
});

export function getEnv() {
  const result = environmentSchema.safeParse({
    MONGODB_URI: process.env.MONGODB_URI,
    JWT_SECRET: process.env.JWT_SECRET,
    APP_URL: process.env.APP_URL,
  });
  if (!result.success) {
    throw new ApiError(503, "Backend environment is not configured", "ENV_NOT_CONFIGURED", result.error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    })));
  }
  return result.data;
}
