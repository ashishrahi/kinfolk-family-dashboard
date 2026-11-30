import mongoose from "mongoose";

const familySchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true, strict: "throw" });

familySchema.index({ createdBy: 1, createdAt: -1 });
export default mongoose.models.Family || mongoose.model("Family", familySchema);
