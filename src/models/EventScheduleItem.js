import mongoose from "mongoose";
import { softDeleteFields } from "@/models/soft-delete-fields";

const eventScheduleItemSchema = new mongoose.Schema({
  ...softDeleteFields,
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: "Family", required: true, index: true },
  eventIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Event" }],
  title: { type: String, required: true, trim: true, minlength: 2, maxlength: 160 },
  time: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  description: { type: String, trim: true, maxlength: 3000 },
  responsiblePerson: { type: String, trim: true, maxlength: 120 },
}, { timestamps: true, strict: "throw" });

eventScheduleItemSchema.index({ familyId: 1, eventIds: 1, time: 1 });
export default mongoose.models.EventScheduleItem || mongoose.model("EventScheduleItem", eventScheduleItemSchema);
