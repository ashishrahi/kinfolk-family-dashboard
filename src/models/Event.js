import mongoose from "mongoose";
import { EVENT_STATUSES } from "@/config/constants";
import { softDeleteFields } from "@/models/soft-delete-fields";

const eventSchema = new mongoose.Schema({
  ...softDeleteFields,
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: "Family", required: true, index: true },
  title: { type: String, required: true, trim: true, minlength: 2, maxlength: 160 },
  eventType: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
  description: { type: String, trim: true, maxlength: 4000 },
  startDate: { type: Date, required: true },
  endDate: { type: Date },
  location: { type: String, trim: true, maxlength: 300 },
  status: { type: String, enum: EVENT_STATUSES, default: "PLANNING" },
  budget: { type: Number, min: 0, max: 100000000, default: 0 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true, strict: "throw" });

eventSchema.index({ familyId: 1, startDate: 1 });
eventSchema.index({ familyId: 1, eventType: 1, startDate: 1 });
eventSchema.index({ familyId: 1, status: 1, startDate: 1 });
export default mongoose.models.Event || mongoose.model("Event", eventSchema);
