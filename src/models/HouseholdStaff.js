import mongoose from "mongoose";
import { softDeleteFields } from "@/models/soft-delete-fields";

const schema = new mongoose.Schema({
  ...softDeleteFields,
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: "Family", required: true, index: true },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  mobileNumber: { type: String, required: true, trim: true, maxlength: 40 },
  normalizedMobile: { type: String, required: true, trim: true },
  skill: { type: String, required: true, trim: true, maxlength: 80 },
  dailyFee: { type: Number, min: 0, default: 0 },
  paymentType: { type: String, enum: ["DAILY", "MONTHLY", "FIXED_PROJECT"], default: "DAILY" },
  joiningDate: Date,
  notes: { type: String, trim: true, maxlength: 3000 },
  status: { type: String, enum: ["ACTIVE", "INACTIVE"], default: "ACTIVE" },
}, { timestamps: true, strict: "throw" });

schema.index({ familyId: 1, normalizedMobile: 1 }, { unique: true });
schema.index({ familyId: 1, status: 1, name: 1 });
export default mongoose.models.HouseholdStaff || mongoose.model("HouseholdStaff", schema);
