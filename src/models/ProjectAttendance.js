import mongoose from "mongoose";
import { softDeleteFields } from "@/models/soft-delete-fields";

const schema = new mongoose.Schema({
  ...softDeleteFields,
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: "Family", required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: "HouseholdProject", required: true },
  staffId: { type: mongoose.Schema.Types.ObjectId, ref: "HouseholdStaff", required: true },
  date: { type: Date, required: true },
  status: { type: String, enum: ["PRESENT", "ABSENT", "HALF_DAY", "LEAVE"], required: true },
  arrivalTime: { type: String, trim: true },
  departureTime: { type: String, trim: true },
  dailyFeeSnapshot: { type: Number, required: true, min: 0 },
  notes: { type: String, trim: true, maxlength: 2000 },
  correctedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
}, { timestamps: true, strict: "throw" });

schema.index(
  { familyId: 1, projectId: 1, staffId: 1, date: 1 },
  { unique: true, partialFilterExpression: { isActive: true } },
);
schema.index({ familyId: 1, date: -1, projectId: 1 });
export default mongoose.models.ProjectAttendance || mongoose.model("ProjectAttendance", schema);
