import mongoose from "mongoose";
import { softDeleteFields } from "@/models/soft-delete-fields";

const schema = new mongoose.Schema({
  ...softDeleteFields,
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: "Family", required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: "HouseholdProject", required: true },
  description: { type: String, required: true, trim: true, minlength: 2, maxlength: 2000 },
  progress: { type: Number, min: 0, max: 100 },
  date: { type: Date, required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true, strict: "throw" });

schema.index({ familyId: 1, projectId: 1, date: -1 });
export default mongoose.models.ProjectActivity || mongoose.model("ProjectActivity", schema);
