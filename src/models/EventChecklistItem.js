import mongoose from "mongoose";
import { TASK_PRIORITIES } from "@/config/constants";
import { softDeleteFields } from "@/models/soft-delete-fields";

const eventChecklistItemSchema = new mongoose.Schema({
  ...softDeleteFields,
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: "Family", required: true, index: true },
  eventIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Event" }],
  title: { type: String, required: true, trim: true, minlength: 2, maxlength: 160 },
  description: { type: String, trim: true, maxlength: 3000 },
  dueDate: { type: Date },
  priority: { type: String, enum: TASK_PRIORITIES, default: "MEDIUM" },
  assignedTo: { type: mongoose.Schema.Types.ObjectId },
  isCompleted: { type: Boolean, default: false },
}, { timestamps: true, strict: "throw" });

eventChecklistItemSchema.index({ familyId: 1, eventIds: 1, isCompleted: 1, dueDate: 1 });
export default mongoose.models.EventChecklistItem || mongoose.model("EventChecklistItem", eventChecklistItemSchema);
