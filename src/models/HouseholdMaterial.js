import mongoose from "mongoose";
import { softDeleteFields } from "@/models/soft-delete-fields";

const schema = new mongoose.Schema({
  ...softDeleteFields,
  familyId: { type: mongoose.Schema.Types.ObjectId, ref: "Family", required: true, index: true },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  category: { type: String, required: true, trim: true, maxlength: 60 },
  unit: { type: String, required: true, trim: true, maxlength: 40 },
  tracksStock: { type: Boolean, default: false },
  currentStock: { type: Number, min: 0, default: 0 },
  minimumStock: { type: Number, min: 0 },
  notes: { type: String, trim: true, maxlength: 2000 },
}, { timestamps: true, strict: "throw" });

schema.index({ familyId: 1, name: 1 });
export default mongoose.models.HouseholdMaterial || mongoose.model("HouseholdMaterial", schema);
