const mongoose = require("mongoose");

const couponSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
  name: { type: String, trim: true, default: "" },
  description: { type: String, trim: true, default: "" },
  discountType: { type: String, enum: ["percent", "fixed"], required: true },
  discountAmount: { type: Number, required: true, min: 0 },
  maximumDiscountAmount: { type: Number, min: 0, default: null },
  minimumOrderAmount: { type: Number, min: 0, default: 0 },
  visibility: { type: String, enum: ["public", "private"], default: "private" },
  startsAt: { type: Date, default: null },
  expiryDate: { type: Date, default: null },
  usageLimit: { type: Number, min: 1, default: null },
  perCustomerLimit: { type: Number, min: 1, default: 1 },
  usageCount: { type: Number, min: 0, default: 0 },
  firstOrderOnly: { type: Boolean, default: false },
  applicableProductIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product" }],
  applicableCategoryIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Category" }],
  allowedCustomerIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

couponSchema.index({ isActive: 1, visibility: 1, startsAt: 1, expiryDate: 1 });
module.exports = mongoose.models.Coupon || mongoose.model("Coupon", couponSchema);
