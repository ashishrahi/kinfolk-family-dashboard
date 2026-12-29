import mongoose from "mongoose";
import { softDeleteFields } from "@/models/soft-delete-fields";

const schema = new mongoose.Schema({
  ...softDeleteFields,
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: "Family", required: true, index: true },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 160 },
  category: { type: String, required: true, trim: true, maxlength: 60 },
  description: { type: String, trim: true, maxlength: 4000 },
  location: { type: String, trim: true, maxlength: 300 },
  startDate: { type: Date, required: true },
  expectedCompletionDate: Date,
  actualCompletionDate: Date,
  status: { type: String, enum: ["PLANNED", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"], default: "PLANNED" },
  estimatedBudget: { type: Number, min: 0, default: 0 },
  notes: { type: String, trim: true, maxlength: 4000 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true, strict: "throw" });

schema.index({ familyId: 1, status: 1, startDate: -1 });
export default mongoose.models.HouseholdProject || mongoose.model("HouseholdProject", schema);
