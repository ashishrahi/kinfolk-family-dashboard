import mongoose from "mongoose";
import { RSVP_STATUSES } from "@/config/constants";
import { softDeleteFields } from "@/models/soft-delete-fields";

const guestSchema = new mongoose.Schema({
  ...softDeleteFields,
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: "Family", required: true, index: true },
  eventIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Event" }],
  familyMemberId: { type: mongoose.Schema.Types.ObjectId, ref: "FamilyMember", index: true },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  phone: { type: String, trim: true, maxlength: 40 },
  email: { type: String, trim: true, lowercase: true, maxlength: 254 },
  group: { type: String, trim: true, maxlength: 100 },
  numberOfAttendees: { type: Number, min: 0, max: 100, default: 1 },
  rsvpStatus: { type: String, enum: RSVP_STATUSES, default: "PENDING" },
  notes: { type: String, trim: true, maxlength: 2000 },
}, { timestamps: true, strict: "throw" });

guestSchema.index({ familyId: 1, eventIds: 1, rsvpStatus: 1 });
guestSchema.index({ familyId: 1, familyMemberId: 1 });
guestSchema.index({ familyId: 1, name: 1 });
export default mongoose.models.Guest || mongoose.model("Guest", guestSchema);
