import mongoose from "mongoose";
import { getEnv } from "@/lib/env";
import { ApiError } from "@/errors/api-error";

const connectionCache = globalThis.__familyMongoConnection || {
  promise: null,
  listenerAttached: false,
};
globalThis.__familyMongoConnection = connectionCache;
if (!connectionCache.listenerAttached) {
  mongoose.connection.on("disconnected", () => {
    connectionCache.promise = null;
  });
  connectionCache.listenerAttached = true;
}

export async function connectToDatabase() {
  if (mongoose.connection.readyState === 1) return mongoose;
  if (connectionCache.promise) return connectionCache.promise;

  const { MONGODB_URI } = getEnv();
  mongoose.set("bufferCommands", false);
  connectionCache.promise = mongoose.connect(MONGODB_URI, {
    serverSelectionTimeoutMS: 8000,
    maxPoolSize: 10,
    minPoolSize: 0,
    autoIndex: process.env.NODE_ENV !== "production",
  }).then(() => mongoose).catch((error) => {
    connectionCache.promise = null;
    if (error?.name === "MongooseServerSelectionError" || error?.name === "MongoServerSelectionError") {
      throw new ApiError(503, "Database service is unavailable", "DATABASE_UNAVAILABLE");
    }
    throw error;
  });

  return connectionCache.promise;
}
