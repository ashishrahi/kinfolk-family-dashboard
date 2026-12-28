import User from "@/models/User";
import Family from "@/models/Family";
import FamilyMembership from "@/models/FamilyMembership";
import AuthSession from "@/models/AuthSession";

export function findUserByEmail(email) {
  return User.findOne({ email }).select("+passwordHash +tokenVersion").lean();
}

export function findUserById(userId) {
  return User.findById(userId).select("+tokenVersion").lean();
}

export function createUser(values, session) {
  return User.create([values], { session }).then(([user]) => user);
}

export function createFamily(values, session) {
  return Family.create([values], { session }).then(([family]) => family);
}

export function createMembership(values, session) {
  return FamilyMembership.create([values], { session }).then(([membership]) => membership);
}

export function listUserFamilies(userId) {
  return FamilyMembership.find({ userId, isActive: { $ne: false } })
    .select("familyId role")
    .populate({ path: "familyId", select: "name createdAt" })
    .sort({ createdAt: 1 })
    .lean();
}

export function createSession(values) {
  return AuthSession.create(values);
}

export function findActiveSession(userId, tokenHash, now = new Date()) {
  return AuthSession.exists({
    userId,
    tokenHash,
    revokedAt: null,
    expiresAt: { $gt: now },
  });
}

export function revokeSession(userId, tokenHash, revokedAt = new Date()) {
  return AuthSession.updateOne(
    { userId, tokenHash, revokedAt: null },
    { $set: { revokedAt } },
  );
}
