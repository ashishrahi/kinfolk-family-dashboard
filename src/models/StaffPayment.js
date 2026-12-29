import mongoose from "mongoose";
import { softDeleteFields } from "@/models/soft-delete-fields";

const schema = new mongoose.Schema({
  ...softDeleteFields,
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: "Family", required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: "HouseholdProject", required: true },
  staffId: { type: mongoose.Schema.Types.ObjectId, ref: "HouseholdStaff", required: true },
  paymentDate: { type: Date, required: true },
  amount: { type: Number, required: true, min: 0.01 },
  paymentMethod: { type: String, trim: true, maxlength: 60 },
  paymentPeriod: { type: String, trim: true, maxlength: 100 },
  reference: { type: String, trim: true, maxlength: 160 },
  notes: { type: String, trim: true, maxlength: 2000 },
  isAdvance: { type: Boolean, default: false },
}, { timestamps: true, strict: "throw" });

schema.index({ familyId: 1, projectId: 1, staffId: 1, paymentDate: -1 });
export default mongoose.models.StaffPayment || mongoose.model("StaffPayment", schema);
