import mongoose from "mongoose";
import { PAYMENT_STATUSES } from "@/config/constants";
import { softDeleteFields } from "@/models/soft-delete-fields";

const expenseSchema = new mongoose.Schema({
  ...softDeleteFields,
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: "Family", required: true, index: true },
  eventIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Event" }],
  title: { type: String, required: true, trim: true, minlength: 2, maxlength: 160 },
  category: { type: String, required: true, trim: true, maxlength: 60 },
  amount: { type: Number, required: true, min: 0, max: 100000000 },
  date: { type: Date, required: true },
  paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: "PENDING" },
  paidBy: { type: String, trim: true, maxlength: 120 },
  notes: { type: String, trim: true, maxlength: 2000 },
}, { timestamps: true, strict: "throw" });

expenseSchema.index({ familyId: 1, eventIds: 1, date: -1 });
expenseSchema.index({ familyId: 1, category: 1, date: -1 });
expenseSchema.index({ familyId: 1, paymentStatus: 1, date: -1 });
export default mongoose.models.Expense || mongoose.model("Expense", expenseSchema);
