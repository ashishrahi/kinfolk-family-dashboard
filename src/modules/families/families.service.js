import mongoose from "mongoose";
import { ApiError } from "@/errors/api-error";
import { requireRole } from "@/middleware/authorize";
import { requireFamilyMembership } from "@/middleware/family-access";
import * as familiesRepository from "@/modules/families/families.repository";
import { parseObjectId } from "@/utils/pagination";

function serializeFamily(family, role) {
  return {
    id: String(family._id),
    name: family.name,
    role,
    createdAt: family.createdAt,
  };
}

export async function list(userId) {
  const memberships = await familiesRepository.listFamiliesForUser(userId);
  return memberships.filter((item) => item.familyId).map((item) => serializeFamily(item.familyId, item.role));
}

export async function create(userId, values) {
  const session = await mongoose.startSession();
  let family;
  try {
    await session.withTransaction(async () => {
      family = await familiesRepository.createFamily({ ...values, createdBy: userId }, session);
      await familiesRepository.createMembership({
        familyId: family._id,
        userId,
        role: "OWNER",
      }, session);
    });
  } finally {
    await session.endSession();
  }
  if (!family) throw new ApiError(500, "Family could not be created", "FAMILY_CREATION_FAILED");
  return serializeFamily(family, "OWNER");
}

export async function get(userId, familyIdValue) {
  const familyId = parseObjectId(familyIdValue, "familyId");
  const { membership } = await requireFamilyMembership(userId, familyId);
  const family = await familiesRepository.findFamilyById(familyId);
  if (!family) throw new ApiError(404, "Family not found", "FAMILY_NOT_FOUND");
  return serializeFamily(family, membership.role);
}

export async function update(userId, familyIdValue, values) {
  const familyId = parseObjectId(familyIdValue, "familyId");
  const { membership } = await requireFamilyMembership(userId, familyId);
  requireRole(membership, ["OWNER"]);
  const family = await familiesRepository.updateFamily(familyId, values);
  if (!family) throw new ApiError(404, "Family not found", "FAMILY_NOT_FOUND");
  return serializeFamily(family, membership.role);
}

export async function listMembers(userId, familyIdValue) {
  const familyId = parseObjectId(familyIdValue, "familyId");
  const { membership } = await requireFamilyMembership(userId, familyId);
  requireRole(membership, ["OWNER"]);
  const memberships = await familiesRepository.listFamilyMemberships(familyId);
  return memberships.filter((item) => item.userId).map((item) => ({
    userId: String(item.userId._id),
    name: item.userId.name,
    email: item.userId.email,
    role: item.role,
    joinedAt: item.createdAt,
  }));
}

export async function addMember(userId, familyIdValue, email) {
  const familyId = parseObjectId(familyIdValue, "familyId");
  const { membership } = await requireFamilyMembership(userId, familyId);
  requireRole(membership, ["OWNER"]);
  const user = await familiesRepository.findUserByEmail(email);
  if (!user) throw new ApiError(404, "An account with that email was not found", "USER_NOT_FOUND");
  let familyMembership = await familiesRepository.findMembership(user._id, familyId);
  if (familyMembership?.isActive !== false) {
    if (familyMembership) throw new ApiError(409, "This account is already a family member", "MEMBERSHIP_ALREADY_EXISTS");
    familyMembership = await familiesRepository.createMembership({
      familyId,
      userId: user._id,
      role: "MEMBER",
    });
  } else {
    familyMembership = await familiesRepository.restoreMembership(user._id, familyId);
  }
  return {
    userId: String(user._id),
    name: user.name,
    email: user.email,
    role: familyMembership.role,
    joinedAt: familyMembership.createdAt,
  };
}

export async function removeMember(ownerId, familyIdValue, memberIdValue) {
  const familyId = parseObjectId(familyIdValue, "familyId");
  const memberId = parseObjectId(memberIdValue, "userId");
  const { membership } = await requireFamilyMembership(ownerId, familyId);
  requireRole(membership, ["OWNER"]);
  const targetMembership = await familiesRepository.findMembership(memberId, familyId);
  if (!targetMembership) throw new ApiError(404, "Family member account not found", "MEMBERSHIP_NOT_FOUND");
  if (targetMembership.role === "OWNER") {
    throw new ApiError(409, "Owner membership cannot be removed", "OWNER_MEMBERSHIP_PROTECTED");
  }
  await familiesRepository.deleteMembership(memberId, familyId, ownerId);
  return { userId: String(memberId), removed: true };
}

export async function restoreMember(ownerId, familyIdValue, memberIdValue) {
  const familyId = parseObjectId(familyIdValue, "familyId");
  const memberId = parseObjectId(memberIdValue, "userId");
  const { membership } = await requireFamilyMembership(ownerId, familyId);
  requireRole(membership, ["OWNER"]);
  const targetMembership = await familiesRepository.findMembership(memberId, familyId);
  if (!targetMembership) throw new ApiError(404, "Family member account not found", "MEMBERSHIP_NOT_FOUND");
  if (targetMembership.role === "OWNER") {
    throw new ApiError(409, "Owner membership cannot be restored", "OWNER_MEMBERSHIP_PROTECTED");
  }
  const restored = await familiesRepository.restoreMembership(memberId, familyId);
  return { userId: String(memberId), restored: restored.isActive !== false };
}
