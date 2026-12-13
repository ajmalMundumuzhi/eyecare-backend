const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema({
  productId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Product",
    required: true
  },
  variantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ProductVariant",
    required: true
  },
  sizeOptionId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },
  categoryId: { type: mongoose.Schema.Types.ObjectId, ref: "Category", default: null },
  offerId: { type: mongoose.Schema.Types.ObjectId, ref: "Offer", default: null },
  offerName: { type: String, default: "" },
  offerApplied: { type: Boolean, default: false },
  originalUnitPriceAUD: { type: Number, min: 0, default: null },
  productName: {
    type: String,
    required: true
  },
  image: {
    type: String,
    default: ""
  },
  variantColor: {
    type: String,
    required: true
  },
  selectedSize: {
    type: String,
    required: true
  },
  sku: {
    type: String,
    default: ""
  },
  quantity: {
    type: Number,
    required: true,
    min: 1
  },
  weightGrams: {
    type: Number,
    required: true,
    min: 1
  },
  totalWeightGrams: {
    type: Number,
    required: true,
    min: 1
  },
  unitPriceAUD: {
    type: Number,
    required: true,
    min: 0
  },
  unitPrice: {
    type: Number,
    required: true,
    min: 0
  },
  subtotal: {
    type: Number,
    required: true,
    min: 0
  }
}, { _id: false });

const orderSchema = new mongoose.Schema({
  orderNumber: {
    type: String,
    unique: true,
    sparse: true
  },
  items: {
    type: [orderItemSchema],
    required: true,
    validate: {
      validator: items => items.length > 0,
      message: "An order must contain at least one item"
    }
  },
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true
  },
  customerName: {
    type: String,
    required: true
  },
  customerEmail: {
    type: String,
    required: true
  },
  phone: {
    type: String,
    required: true
  },
  addressId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Address",
    default: null
  },
  shippingAddress: {
    type: mongoose.Schema.Types.Mixed,
    required: true
  },
  country: {
    type: String,
    required: true
  },
  city: {
    type: String,
    required: true
  },
  totalWeightGrams: {
    type: Number,
    required: true,
    min: 1
  },
  shippingSlab: {
    type: mongoose.Schema.Types.Mixed,
    required: true
  },
  offerDiscountAUD: { type: Number, min: 0, default: 0 },
  offerDiscount: { type: Number, min: 0, default: 0 },
  appliedOffers: { type: [mongoose.Schema.Types.Mixed], default: [] },
  membershipTierId: { type: mongoose.Schema.Types.ObjectId, ref: "MembershipTier", default: null },
  membershipDiscountPercentage: { type: Number, min: 0, max: 100, default: 0 },
  membershipDiscountAUD: { type: Number, min: 0, default: 0 },
  membershipDiscount: { type: Number, min: 0, default: 0 },
  codAdditionalChargeAUD: { type: Number, min: 0, default: 0 },
  codAdditionalCharge: { type: Number, min: 0, default: 0 },
  couponCode: { type: String, default: null },
  couponId: { type: mongoose.Schema.Types.ObjectId, ref: "Coupon", default: null },
  couponDiscountAUD: { type: Number, min: 0, default: 0 },
  couponDiscount: { type: Number, min: 0, default: 0 },
  subtotalAUD: {
    type: Number,
    required: true,
    min: 0
  },
  shippingChargeAUD: {
    type: Number,
    required: true,
    min: 0
  },
  totalAmountAUD: {
    type: Number,
    required: true,
    min: 0
  },
  exchangeRate: {
    type: Number,
    required: true,
    min: 0
  },
  exchangeRateDate: {
    type: String,
    required: true
  },
  exchangeRateFetchedAt: {
    type: Date,
    required: true
  },
  subtotal: {
    type: Number,
    required: true,
    min: 0
  },
  shippingCharge: {
    type: Number,
    required: true,
    min: 0
  },
  totalAmount: {
    type: Number,
    required: true,
    min: 0
  },
  currency: {
    type: String,
    enum: ["AUD", "NZD", "USD", "CAD", "GBP", "MYR", "SGD"],
    required: true
  },
  paymentMethod: {
    type: String,
    enum: ["stripe", "cod"],
    required: true
  },
  paymentStatus: {
    type: String,
    enum: ["pending", "paid", "failed", "refunded", "partially_refunded"],
    default: "pending"
  },
  paymentTransactionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "PaymentTransaction",
    default: null
  },
  status: {
    type: String,
    enum: ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"],
    default: "pending"
  },
  stockReserved: {
    type: Boolean,
    default: false
  },
  stockReservationExpiresAt: {
    type: Date,
    default: null
  },
  trackingProvider: {
    type: String,
    default: ""
  },
  trackingNumber: {
    type: String,
    default: ""
  },
  trackingUrl: {
    type: String,
    default: ""
  }
}, { timestamps: true });

orderSchema.index({ customerEmail: 1 });
orderSchema.index({ customerId: 1, status: 1 });
orderSchema.index({ stockReserved: 1, stockReservationExpiresAt: 1 });

module.exports =
  mongoose.models.Order ||
  mongoose.model("Order", orderSchema);