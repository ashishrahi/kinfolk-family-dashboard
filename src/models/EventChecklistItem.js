import mongoose from "mongoose";
import { TASK_PRIORITIES } from "@/config/constants";

const eventChecklistItemSchema = new mongoose.Schema({
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: "Family", required: true, index: true },
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true, index: true },
  title: { type: String, required: true, trim: true, minlength: 2, maxlength: 160 },
  description: { type: String, trim: true, maxlength: 3000 },
  dueDate: { type: Date },
  priority: { type: String, enum: TASK_PRIORITIES, default: "MEDIUM" },
  assignedTo: { type: mongoose.Schema.Types.ObjectId },
  isCompleted: { type: Boolean, default: false },
}, { timestamps: true, strict: "throw" });

eventChecklistItemSchema.index({ familyId: 1, eventId: 1, isCompleted: 1, dueDate: 1 });
export default mongoose.models.EventChecklistItem || mongoose.model("EventChecklistItem", eventChecklistItemSchema);
