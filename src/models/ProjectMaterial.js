import mongoose from "mongoose";
import { softDeleteFields } from "@/models/soft-delete-fields";

const schema = new mongoose.Schema({
  ...softDeleteFields,
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: "Family", required: true, index: true },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: "HouseholdProject", required: true },
  materialId: { type: mongoose.Schema.Types.ObjectId, ref: "HouseholdMaterial", required: true },
  quantityPurchased: { type: Number, required: true, min: 0.001 },
  purchasePrice: { type: Number, required: true, min: 0 },
  totalAmount: { type: Number, required: true, min: 0 },
  paidAmount: { type: Number, min: 0, default: 0 },
  paymentStatus: { type: String, enum: ["PENDING", "PARTIAL", "PAID"], default: "PENDING" },
  paymentMethod: { type: String, trim: true, maxlength: 60 },
  paidBy: { type: String, trim: true, maxlength: 120 },
  purchaseDate: { type: Date, required: true },
  vendor: { type: String, trim: true, maxlength: 160 },
  receiptReference: { type: String, trim: true, maxlength: 160 },
  quantityUsed: { type: Number, min: 0, default: 0 },
  notes: { type: String, trim: true, maxlength: 2000 },
}, { timestamps: true, strict: "throw" });

schema.index({ familyId:  1, projectId: 1, purchaseDate: -1 });
schema.index({ familyId: 1, materialId: 1, projectId: 1 });
export default mongoose.models.ProjectMaterial || mongoose.model("ProjectMaterial", schema);
