import Family from "@/models/Family";
import FamilyMember from "@/models/FamilyMember";
import FamilyMembership from "@/models/FamilyMembership";
import Event from "@/models/Event";
import { ApiError } from "@/errors/api-error";
import { parseObjectId } from "@/utils/pagination";

export async function getFamilyMembership(userId, familyId) {
  const validFamilyId = parseObjectId(String(familyId), "familyId");
  const membership = await FamilyMembership.findOne({
    userId,
    familyId: validFamilyId,
    isActive: { $ne: false },
  }).lean();
  if (!membership) throw new ApiError(403, "You are not a member of this family", "FAMILY_ACCESS_DENIED");
  return membership;
}

export async function requireFamilyMembership(userId, familyId) {
  const membership = await getFamilyMembership(userId, familyId);
  const family = await Family.findById(familyId).select("_id name").lean();
  if (!family) throw new ApiError(404, "Family not found", "FAMILY_NOT_FOUND");
  return { membership, family };
}

export async function assertEventBelongsToFamily(eventId, familyId) {
  if (!eventId) return null;
  const validEventId = parseObjectId(String(eventId), "eventId");
  const event = await Event.findOne({ _id: validEventId, familyId }).select("_id").lean();
  if (!event) throw new ApiError(404, "Event not found in this family", "EVENT_NOT_FOUND");
  return event;
}

export async function assertFamilyMemberBelongsToFamily(memberId, familyId) {
  if (!memberId) return null;
  const validMemberId = parseObjectId(String(memberId), "familyMemberId");
  const member = await FamilyMember.findOne({ _id: validMemberId, familyId }).select("_id").lean();
  if (!member) throw new ApiError(400, "Family member must belong to this family", "INVALID_FAMILY_MEMBER");
  return member;
}

export async function assertAssigneeBelongsToFamily(assigneeId, familyId) {
  if (!assigneeId) return null;
  const validAssigneeId = parseObjectId(String(assigneeId), "assignedTo");
  const [familyProfile, membership] = await Promise.all([
    FamilyMember.exists({ _id: validAssigneeId, familyId }),
    FamilyMembership.exists({ userId: validAssigneeId, familyId, isActive: { $ne: false } }),
  ]);
  if (!familyProfile && !membership) {
    throw new ApiError(400, "Assigned person must belong to this family", "INVALID_ASSIGNEE");
  }
  return validAssigneeId;
}
