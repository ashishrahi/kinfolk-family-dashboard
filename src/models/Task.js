import mongoose from "mongoose";
import { TASK_PRIORITIES, TASK_STATUSES } from "@/config/constants";
import { softDeleteFields } from "@/models/soft-delete-fields";

const taskSchema = new mongoose.Schema({
  ...softDeleteFields,
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: "Family", required: true, index: true },
  title: { type: String, required: true, trim: true, minlength: 2, maxlength: 160 },
  description: { type: String, trim: true, maxlength: 4000 },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, required: false },
  dueDate: { type: Date },
  priority: { type: String, enum: TASK_PRIORITIES, default: "MEDIUM" },
  status: { type: String, enum: TASK_STATUSES, default: "TODO" },
  eventIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Event" }],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true, strict: "throw" });

taskSchema.index({ familyId: 1, status: 1, dueDate: 1 });
taskSchema.index({ familyId: 1, priority: 1, dueDate: 1 });
taskSchema.index({ familyId: 1, assignedTo: 1, status: 1 });
taskSchema.index({ familyId: 1, eventIds: 1 });
export default mongoose.models.Task || mongoose.model("Task", taskSchema);
