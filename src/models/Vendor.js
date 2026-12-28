import mongoose from "mongoose";
import { PAYMENT_STATUSES } from "@/config/constants";
import { softDeleteFields } from "@/models/soft-delete-fields";

const vendorSchema = new mongoose.Schema({
  ...softDeleteFields,
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: "Family", required: true, index: true },
  eventIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Event" }],
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 160 },
  category: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
  phone: { type: String, trim: true, maxlength: 40 },
  email: { type: String, trim: true, lowercase: true, maxlength: 254 },
  address: { type: String, trim: true, maxlength: 300 },
  amount: { type: Number, min: 0, max: 100000000, default: 0 },
  paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: "PENDING" },
  notes: { type: String, trim: true, maxlength: 2000 },
}, { timestamps: true, strict: "throw" });

vendorSchema.index({ familyId: 1, eventIds: 1, category: 1 });
vendorSchema.index({ familyId: 1, paymentStatus: 1, createdAt: -1 });
export default mongoose.models.Vendor || mongoose.model("Vendor", vendorSchema);
