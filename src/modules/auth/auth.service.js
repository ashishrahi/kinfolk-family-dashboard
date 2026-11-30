import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { SignJWT, jwtVerify } from "jose";
import { AUTH_COOKIE_NAME, AUTH_SESSION_SECONDS } from "@/config/constants";
import { ApiError } from "@/errors/api-error";
import { getEnv } from "@/lib/env";
import * as authRepository from "@/modules/auth/auth.repository";

const BCRYPT_ROUNDS = 12;
let dummyHashPromise;

function publicUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

async function getDummyPasswordHash() {
  if (!dummyHashPromise) {
    dummyHashPromise = bcrypt.hash(randomBytes(32).toString("hex"), BCRYPT_ROUNDS);
  }
  return dummyHashPromise;
}

function hashSessionId(sessionId) {
  return createHash("sha256").update(sessionId).digest("hex");
}

async function verifySessionToken(token) {
  const { APP_URL, JWT_SECRET } = getEnv();
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(JWT_SECRET), {
      algorithms: ["HS256"],
      issuer: APP_URL,
      audience: "family-dashboard",
      requiredClaims: ["sub", "jti", "exp", "iat"],
    });
    return payload;
  } catch (error) {
    if (error?.code?.startsWith("ERR_JWT") || error?.code?.startsWith("ERR_JWS")) return null;
    throw error;
  }
}

async function signSession(user) {
  const { APP_URL, JWT_SECRET } = getEnv();
  const sessionId = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + AUTH_SESSION_SECONDS * 1000);
  await authRepository.createSession({
    userId: user._id,
    tokenHash: hashSessionId(sessionId),
    expiresAt,
  });
  return new SignJWT({ ver: user.tokenVersion || 0 })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(String(user._id))
    .setJti(sessionId)
    .setIssuer(APP_URL)
    .setAudience("family-dashboard")
    .setIssuedAt()
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(new TextEncoder().encode(JWT_SECRET));
}

export async function register({ name, email, password, familyName }) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const session = await mongoose.startSession();
  let created;
  try {
    await session.withTransaction(async () => {
      const user = await authRepository.createUser({
        name,
        email,
        passwordHash,
      }, session);
      const family = await authRepository.createFamily({
        name: familyName || `${name}'s Family`,
        createdBy: user._id,
      }, session);
      await authRepository.createMembership({
        userId: user._id,
        familyId: family._id,
        role: "OWNER",
      }, session);
      created = { user, family };
    });
  } finally {
    await session.endSession();
  }
  if (!created) throw new ApiError(500, "Account could not be created", "REGISTRATION_FAILED");
  return {
    user: publicUser(created.user),
    family: { id: String(created.family._id), name: created.family.name, role: "OWNER" },
    token: await signSession(created.user),
  };
}

export async function login({ email, password }) {
  const user = await authRepository.findUserByEmail(email);
  const passwordHash = user?.passwordHash || await getDummyPasswordHash();
  const validPassword = await bcrypt.compare(password, passwordHash);
  if (!user || !validPassword) {
    throw new ApiError(401, "Email or password is incorrect", "INVALID_CREDENTIALS");
  }
  return {
    user: publicUser(user),
    token: await signSession(user),
  };
}

export async function getSessionUser(request) {
  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  if (!token) return null;
  const payload = await verifySessionToken(token);
  if (!payload) return null;
  const activeSession = await authRepository.findActiveSession(payload.sub, hashSessionId(payload.jti));
  if (!activeSession) return null;
  const user = await authRepository.findUserById(payload.sub);
  if (!user || (user.tokenVersion || 0) !== payload.ver) return null;
  return publicUser(user);
}

export async function revokeCurrentSession(request) {
  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  if (!token) return;
  const payload = await verifySessionToken(token);
  if (!payload) return;
  await authRepository.revokeSession(payload.sub, hashSessionId(payload.jti));
}

export async function getCurrentUserFamilies(userId) {
  const memberships = await authRepository.listUserFamilies(userId);
  return memberships
    .filter((membership) => membership.familyId)
    .map((membership) => ({
      id: String(membership.familyId._id),
      name: membership.familyId.name,
      role: membership.role,
    }));
}
