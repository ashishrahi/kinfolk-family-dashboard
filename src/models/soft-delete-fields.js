import mongoose from "mongoose";

export const softDeleteFields = {
  isActive: { type: Boolean, default: true },
  deactivatedAt: { type: Date, default: null },
  deactivatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
};
