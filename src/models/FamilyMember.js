import mongoose from "mongoose";
import { softDeleteFields } from "@/models/soft-delete-fields";

const familyMemberSchema = new mongoose.Schema({
  ...softDeleteFields,
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: "Family", required: true, index: true },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  relationship: { type: String, required: true, trim: true, maxlength: 50 },
  dateOfBirth: { type: Date },
  gender: { type: String, trim: true, maxlength: 40 },
  phone: { type: String, trim: true, maxlength: 40 },
  email: { type: String, trim: true, lowercase: true, maxlength: 254 },
  avatar: { type: String, trim: true, maxlength: 500 },
  notes: { type: String, trim: true, maxlength: 2000 },
}, { timestamps: true, strict: "throw" });

familyMemberSchema.index({ familyId: 1, name: 1 });
familyMemberSchema.index({ familyId: 1, relationship: 1, createdAt: -1 });
export default mongoose.models.FamilyMember || mongoose.model("FamilyMember", familyMemberSchema);
