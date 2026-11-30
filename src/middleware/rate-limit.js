import { createHmac } from "node:crypto";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { getEnv } from "@/lib/env";
import { ApiError } from "@/errors/api-error";

const limiterCache = globalThis.__familyRateLimit || { indexPromise: null };
globalThis.__familyRateLimit = limiterCache;

function rateLimitKey(request, action, windowMs) {
  const { JWT_SECRET } = getEnv();
  const proxyIp = request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const ipHash = createHmac("sha256", JWT_SECRET).update(proxyIp).digest("hex");
  const bucket = Math.floor(Date.now() / windowMs);
  return `${action}:${ipHash}:${bucket}`;
}

export async function enforceRateLimit(request, { action, limit, windowMs }) {
  await connectToDatabase();
  const collection = mongoose.connection.db.collection("api_rate_limits");
  if (!limiterCache.indexPromise) {
    limiterCache.indexPromise = collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch((error) => {
      limiterCache.indexPromise = null;
      throw error;
    });
  }
  await limiterCache.indexPromise;

  const key = rateLimitKey(request, action, windowMs);
  const bucketEnd = (Math.floor(Date.now() / windowMs) + 1) * windowMs;
  const result = await collection.findOneAndUpdate(
    { _id: key },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(bucketEnd) } },
    { upsert: true, returnDocument: "after", includeResultMetadata: false },
  );
  const record = result?.value || result;
  if (record.count > limit) {
    const retryAfter = Math.max(1, Math.ceil((bucketEnd - Date.now()) / 1000));
    throw new ApiError(429, "Too many requests. Please try again later.", "RATE_LIMITED", [{ retryAfter }]);
  }
}
