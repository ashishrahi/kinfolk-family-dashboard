import Family from "@/models/Family";
import FamilyMembership from "@/models/FamilyMembership";
import User from "@/models/User";

export function listFamiliesForUser(userId) {
  return FamilyMembership.find({ userId })
    .select("familyId role")
    .populate({ path: "familyId", select: "name createdBy createdAt" })
    .sort({ createdAt: 1 })
    .lean();
}

export function findFamilyById(familyId) {
  return Family.findById(familyId).lean();
}

export function createFamily(values, session) {
  return Family.create([values], { session }).then(([family]) => family);
}

export function updateFamily(familyId, values) {
  return Family.findByIdAndUpdate(familyId, { $set: values }, {
    new: true,
    runValidators: true,
    strict: "throw",
  }).lean();
}

export function findUserByEmail(email) {
  return User.findOne({ email }).select("_id email name").lean();
}

export function createMembership(values, session) {
  return FamilyMembership.create([values], { session }).then(([membership]) => membership);
}

export function listFamilyMemberships(familyId) {
  return FamilyMembership.find({ familyId })
    .select("userId role createdAt")
    .populate({ path: "userId", select: "name email" })
    .sort({ createdAt: 1 })
    .lean();
}

export function findMembership(userId, familyId) {
  return FamilyMembership.findOne({ userId, familyId }).lean();
}

export function deleteMembership(userId, familyId) {
  return FamilyMembership.findOneAndDelete({ userId, familyId }).lean();
}
