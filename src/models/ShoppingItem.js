import mongoose from "mongoose";
import { SHOPPING_STATUSES, SHOPPING_TYPES } from "@/config/constants";

const shoppingItemSchema = new mongoose.Schema({
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: "Family", required: true, index: true },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 160 },
  quantity: { type: String, trim: true, maxlength: 80, default: "1" },
  category: { type: String, trim: true, maxlength: 60 },
  shoppingType: { type: String, enum: SHOPPING_TYPES, default: "DAILY" },
  estimatedPrice: { type: Number, min: 0, max: 100000000, default: 0 },
  actualPrice: { type: Number, min: 0, max: 100000000 },
  assignedTo: { type: mongoose.Schema.Types.ObjectId },
  status: { type: String, enum: SHOPPING_STATUSES, default: "PENDING" },
  notes: { type: String, trim: true, maxlength: 2000 },
}, { timestamps: true, strict: "throw" });

shoppingItemSchema.index({ familyId: 1, status: 1, createdAt: -1 });
shoppingItemSchema.index({ familyId: 1, category: 1, status: 1 });
shoppingItemSchema.index({ familyId: 1, assignedTo: 1, status: 1 });
export default mongoose.models.ShoppingItem || mongoose.model("ShoppingItem", shoppingItemSchema);
