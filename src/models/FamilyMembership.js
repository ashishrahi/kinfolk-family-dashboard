import mongoose from "mongoose";
import { USER_ROLES } from "@/config/constants";
import { softDeleteFields } from "@/models/soft-delete-fields";

const familyMembershipSchema = new mongoose.Schema({
  ...softDeleteFields,
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: "Family", required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  role: { type: String, enum: USER_ROLES, default: "MEMBER", required: true },
}, { timestamps: true, strict: "throw" });

familyMembershipSchema.index({ familyId: 1, userId: 1 }, { unique: true, name: "family_membership_unique" });
familyMembershipSchema.index({ userId: 1, createdAt: -1 });
export default mongoose.models.FamilyMembership || mongoose.model("FamilyMembership", familyMembershipSchema);
