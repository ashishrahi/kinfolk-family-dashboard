import mongoose from "mongoose";
import { softDeleteFields } from "@/models/soft-delete-fields";

const schema = new mongoose.Schema({
  ...softDeleteFields,
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: "Family", required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: "HouseholdProject", required: true },
  category: { type: String, enum: ["LABOUR", "MATERIALS", "TRANSPORTATION", "EQUIPMENT", "CONTRACTOR", "OTHER"], required: true },
  description: { type: String, required: true, trim: true, minlength: 2, maxlength: 300 },
  amount: { type: Number, required: true, min: 0 },
  paidAmount: { type: Number, min: 0, default: 0 },
  date: { type: Date, required: true },
  paymentStatus: { type: String, enum: ["PENDING", "PARTIAL", "PAID"], default: "PENDING" },
  paidBy: { type: String, trim: true, maxlength: 120 },
  paymentMethod: { type: String, trim: true, maxlength: 60 },
  receiptReference: { type: String, trim: true, maxlength: 160 },
  notes: { type: String, trim: true, maxlength: 2000 },
}, { timestamps: true, strict: "throw" });

schema.index({ familyId: 1, projectId: 1, date: -1 });
schema.index({ familyId: 1, category: 1, date: -1 });
export default mongoose.models.HouseholdExpense || mongoose.model("HouseholdExpense", schema);
