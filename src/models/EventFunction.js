import mongoose from "mongoose";

const eventFunctionSchema = new mongoose.Schema({
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: "Family", required: true, index: true },
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true, index: true },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  date: { type: Date, required: true },
  startTime: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  endTime: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  venue: { type: String, trim: true, maxlength: 300 },
  description: { type: String, trim: true, maxlength: 3000 },
}, { timestamps: true, strict: "throw" });

eventFunctionSchema.index({ familyId: 1, eventId: 1, date: 1 });
export default mongoose.models.EventFunction || mongoose.model("EventFunction", eventFunctionSchema);
