const mongoose = require("mongoose");

const productSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  slug: {
    type: String,
    unique: true,
    sparse: true,
    trim: true
  },
  description: { type: String, default: "" },
  brand: { type: String, trim: true, default: "", index: true },
  gender: { type: String, trim: true, lowercase: true, enum: ["", "men", "women", "unisex", "kids"], default: "", index: true },
  tags: { type: [String], default: [] },
  seo: { title: { type: String, trim: true, default: "" }, description: { type: String, trim: true, default: "" }, canonicalUrl: { type: String, trim: true, default: "" } },
  categoryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Category",
    default: null
  },
  subcategoryIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: "Category"
  }],
  offerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Offer",
    default: null
  },
  isActive: {
    type: Boolean,
    default: true
  },
  isBestSeller: {
    type: Boolean,
    default: false,
    index: true
  },
  details: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  }
}, { timestamps: true });

productSchema.index({ categoryId: 1, isActive: 1 });
productSchema.index({ name: "text", description: "text" });

module.exports = mongoose.model("Product", productSchema);