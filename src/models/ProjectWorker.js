import mongoose from "mongoose";
import { softDeleteFields } from "@/models/soft-delete-fields";

const schema = new mongoose.Schema({
  ...softDeleteFields,
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: "Family", required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: "HouseholdProject", required: true },
  staffId: { type: mongoose.Schema.Types.ObjectId, ref: "HouseholdStaff", required: true },
  agreedDailyFee: { type: Number, required: true, min: 0 },
  assignmentDate: { type: Date, required: true },
  role: { type: String, trim: true, maxlength: 100 },
  status: { type: String, enum: ["ACTIVE", "COMPLETED", "INACTIVE"], default: "ACTIVE" },
  paymentRevision: { type: Number, default: 0 },
}, { timestamps: true, strict: "throw" });

schema.index({ familyId: 1, projectId: 1, staffId: 1 }, { unique: true, partialFilterExpression: { isActive: true } });
schema.index({ familyId: 1, projectId: 1, status: 1 });
export default mongoose.models.ProjectWorker || mongoose.model("ProjectWorker", schema);
