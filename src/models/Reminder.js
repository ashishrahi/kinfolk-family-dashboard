import mongoose from "mongoose";
import { REMINDER_STATUSES } from "@/config/constants";
import { softDeleteFields } from "@/models/soft-delete-fields";

const reminderSchema = new mongoose.Schema({
  ...softDeleteFields,
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: "Family", required: true, index: true },
  title: { type: String, required: true, trim: true, minlength: 2, maxlength: 160 },
  description: { type: String, trim: true, maxlength: 4000 },
  date: { type: Date, required: true },
  time: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  eventIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Event" }],
  assignedTo: { type: mongoose.Schema.Types.ObjectId },
  status: { type: String, enum: REMINDER_STATUSES, default: "UPCOMING" },
}, { timestamps: true, strict: "throw" });

reminderSchema.index({ familyId: 1, status: 1, date: 1, time: 1 });
reminderSchema.index({ familyId: 1, eventIds: 1, date: 1 });
export default mongoose.models.Reminder || mongoose.model("Reminder", reminderSchema);
