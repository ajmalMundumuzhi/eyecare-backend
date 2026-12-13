const mongoose = require("mongoose");
const Cart = require("../../models/Cart");
const Product = require("../../models/Product");
const ProductVariant = require("../../models/ProductVariant");
const Address = require("../../models/Address");
const ShippingRate = require("../../models/ShippingRate");
const PaymentSetting = require("../../models/PaymentSettings");
const MembershipTier = require("../../models/MembershipTier");
const User = require("../../models/User");
const pricingService = require("../../services/pricing.service");
const Order = require("../../models/Order");
const currencyService = require("../currency/currency.service");
const couponService = require("../coupons/coupons.service");
const orderService = require("../orders/orders.service");

function createError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function normalize(value) {
  return String(value || "").trim().toLowerCase();
}

function findSlab(slabs, grams) {
  return (slabs || []).find(slab => Number(grams) > Number(slab.minWeightGrams) && Number(grams) <= Number(slab.maxWeightGrams));
}

async function buildCartCheckout(userId, data) {
  if (!mongoose.isValidObjectId(userId)) throw createError("Invalid customer ID", 400);
  const [cart, address] = await Promise.all([
    Cart.findOne({ userId }).lean(),
    Address.findOne({ _id: data.addressId, userId }).lean()
  ]);
  if (!address) throw createError("Delivery address was not found", 404);
  if (!cart || !cart.items?.length) throw createError("Your cart is empty", 400);

  const activeRates = await ShippingRate.find({ isActive: true }).lean();
  const countryConfig = activeRates.find(rate => normalize(rate.country) === normalize(address.country) || String(rate.countryCode).toUpperCase() === String(address.country).toUpperCase());
  if (!countryConfig) throw createError("Shipping is not available for this country", 404);
  if (data.currency && data.currency !== countryConfig.currency) throw createError("Selected currency does not match the delivery country", 400);

  const currency = countryConfig.currency;
  const rateData = await currencyService.getCurrencyRates(currency);
  const exchangeRate = Number(rateData.exchangeRate ?? rateData.rates?.[currency] ?? 1);
  if (!Number.isFinite(exchangeRate) || exchangeRate <= 0) throw createError("Unable to obtain a valid exchange rate", 503);

  const merged = new Map();
  for (const entry of cart.items) {
    const key = `${entry.productId}:${entry.variantId}:${entry.sizeOptionId}`;
    const old = merged.get(key);
    if (old) old.quantity += Number(entry.quantity);
    else merged.set(key, { productId: entry.productId, variantId: entry.variantId, sizeOptionId: entry.sizeOptionId, quantity: Number(entry.quantity) });
  }

  const items = [];
  let subtotalAUD = 0;
  let totalWeightGrams = 0;
  for (const item of merged.values()) {
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 100) throw createError("Cart contains an invalid quantity", 400);
    const [product, variant] = await Promise.all([
      Product.findOne({ _id: item.productId, isActive: true }).lean(),
      ProductVariant.findOne({ _id: item.variantId, productId: item.productId, isActive: true }).lean()
    ]);
    if (!product || !variant) throw createError("A cart product is no longer available", 409);
    const size = (variant.sizes || []).find(s => String(s._id) === String(item.sizeOptionId) && s.isActive !== false);
    if (!size) throw createError(`Selected option for ${product.name} is unavailable`, 409);
    if (Number(size.stock) < item.quantity) throw createError(`Only ${size.stock} items are available for ${product.name}`, 409);
    const offerPricing = await pricingService.priceProductUnit(product, Number(size.price));
    const unitPriceAUD = Number(offerPricing.price);
    const originalUnitPriceAUD = Number(size.price);
    const weightGrams = Number(size.weightGrams);
    if (!Number.isFinite(unitPriceAUD) || unitPriceAUD < 0 || !Number.isFinite(weightGrams) || weightGrams <= 0) throw createError(`Invalid price or weight for ${product.name}`, 422);
    const itemSubtotalAUD = roundMoney(unitPriceAUD * item.quantity);
    subtotalAUD += itemSubtotalAUD;
    totalWeightGrams += weightGrams * item.quantity;
    items.push({
      ...item,
      categoryId: product.categoryId || null,
      offerId: offerPricing.offerId,
      offerName: offerPricing.offerName,
      offerApplied: offerPricing.offerApplied,
      originalUnitPriceAUD,
      productName: product.name,
      image: variant.images?.[0] || "",
      variantColor: variant.color,
      selectedSize: size.size,
      sku: size.sku || "",
      weightGrams,
      totalWeightGrams: weightGrams * item.quantity,
      unitPriceAUD,
      unitPrice: roundMoney(unitPriceAUD * exchangeRate),
      subtotal: roundMoney(unitPriceAUD * exchangeRate) * item.quantity,
      lineSubtotalAUD: itemSubtotalAUD
    });
  }
  subtotalAUD = roundMoney(subtotalAUD);
  totalWeightGrams = Math.ceil(totalWeightGrams);
  const cartOfferResult = await pricingService.calculateCartOfferDiscount(items);
  const offerDiscountAUD = Math.min(subtotalAUD, roundMoney(cartOfferResult.discount));
  const productOfferSnapshots = [...new Map(items.filter(item => item.offerApplied && item.offerId).map(item => [String(item.offerId), { offerId: item.offerId, name: item.offerName, type: "discount" }])).values()];
  const appliedOffers = [...productOfferSnapshots, ...cartOfferResult.applied];
  const appliedOfferIds = appliedOffers.map(item => item.offerId);
  const afterOfferSubtotalAUD = roundMoney(Math.max(0, subtotalAUD - offerDiscountAUD));

  const cityOverride = (countryConfig.cityOverrides || []).find(c => c.isActive && normalize(c.city) === normalize(address.city));
  const slabs = cityOverride ? cityOverride.weightSlabs : countryConfig.weightSlabs;
  const slab = findSlab(slabs, totalWeightGrams);
  if (!slab) throw createError(`Shipping is not configured for a total weight of ${totalWeightGrams}g`, 422);
  const shippingChargeAUD = roundMoney(Number(slab.rate));

  const user = await User.findById(userId).select("name email phone membershipTierId").lean();
  if (!user) throw createError("Customer account was not found", 404);
  const tier = user.membershipTierId ? await MembershipTier.findOne({ _id: user.membershipTierId, isActive: true }).lean() : null;
  const membershipDiscountPercentage = Number(tier?.discountPercentage || 0);
  const membershipDiscountAUD = roundMoney(afterOfferSubtotalAUD * membershipDiscountPercentage / 100);
  const discountedSubtotalAUD = roundMoney(Math.max(0, afterOfferSubtotalAUD - membershipDiscountAUD));
  let coupon = null;
  let couponDiscountAUD = 0;
  if (data.couponCode) {
    coupon = await couponService.validateCoupon(data.couponCode, discountedSubtotalAUD, {
      customerId: userId,
      items: items.map(item => ({ productId: item.productId, categoryId: item.categoryId, subtotalAUD: item.lineSubtotalAUD }))
    });
    couponDiscountAUD = roundMoney(coupon.calculatedDiscount);
  }

  const subtotal = roundMoney(subtotalAUD * exchangeRate);
  const shippingCharge = roundMoney(shippingChargeAUD * exchangeRate);
  const membershipDiscount = roundMoney(membershipDiscountAUD * exchangeRate);
  const couponDiscount = roundMoney(couponDiscountAUD * exchangeRate);
  const offerDiscount = roundMoney(offerDiscountAUD * exchangeRate);
  const discount = roundMoney(offerDiscount + membershipDiscount + couponDiscount);
  const totalAmountAUD = roundMoney(Math.max(0, subtotalAUD - offerDiscountAUD - membershipDiscountAUD - couponDiscountAUD) + shippingChargeAUD);
  const totalAmount = roundMoney(Math.max(0, subtotal - discount) + shippingCharge);

  return {
    user, address, countryConfig, currency, rateData, exchangeRate, tier, membershipDiscountPercentage, membershipDiscountAUD, membershipDiscount, offerDiscountAUD, offerDiscount, appliedOffers, appliedOfferIds,
    items, subtotalAUD, shippingChargeAUD, couponDiscountAUD, totalAmountAUD,
    subtotal, shippingCharge, discount, couponDiscount, totalAmount, totalWeightGrams,
    couponCode: coupon?.code || null,
    couponId: coupon?.couponId || null,
    membershipTierId: tier?._id || null,
    coupon,
    shippingSlab: {
      label: slab.label,
      minWeightGrams: slab.minWeightGrams,
      maxWeightGrams: slab.maxWeightGrams,
      rate: slab.rate,
      rateType: cityOverride ? "city" : "country",
      city: cityOverride?.city || null
    }
  };
}

async function previewCheckout(userId, data) {
  const checkout = await buildCartCheckout(userId, data);
  return {
    items: checkout.items.map(({ productId, variantId, sizeOptionId, productName, image, variantColor, selectedSize, sku, quantity, unitPrice, subtotal }) => ({ productId, variantId, sizeOptionId, productName, image, variantColor, selectedSize, sku, quantity, unitPrice, subtotal })),
    currency: checkout.currency,
    exchangeRate: checkout.exchangeRate,
    rateDate: checkout.rateData.rateDate,
    subtotal: checkout.subtotal,
    shippingCharge: checkout.shippingCharge,
    discount: checkout.discount,
    offerDiscount: checkout.offerDiscount,
    appliedOffers: checkout.appliedOffers,
    membershipDiscount: checkout.membershipDiscount,
    membershipDiscountPercentage: checkout.membershipDiscountPercentage,
    couponDiscount: checkout.couponDiscount,
    couponCode: checkout.couponCode,
    totalAmount: checkout.totalAmount,
    subtotalAUD: checkout.subtotalAUD,
    shippingChargeAUD: checkout.shippingChargeAUD,
    offerDiscountAUD: checkout.offerDiscountAUD,
    membershipDiscountAUD: checkout.membershipDiscountAUD,
    couponDiscountAUD: checkout.couponDiscountAUD,
    totalAmountAUD: checkout.totalAmountAUD,
    totalWeightGrams: checkout.totalWeightGrams,
    shippingSlab: checkout.shippingSlab
  };
}

async function createCodOrder(userId, data) {
  const settings = await PaymentSetting.findOne({ key: "default" }).lean();
  if (!settings?.cod?.enabled) throw createError("Cash on delivery is currently unavailable", 400);
  const checkout = await buildCartCheckout(userId, data);
  const payableWithCodFee = roundMoney(checkout.totalAmount + Number(settings.cod.additionalCharge || 0));
  if (payableWithCodFee < Number(settings.cod.minimumOrderAmount || 0) || payableWithCodFee > Number(settings.cod.maximumOrderAmount || Infinity)) {
    throw createError("Order amount is outside the allowed cash-on-delivery range", 400);
  }
  const items = checkout.items.map(item => ({ productId: item.productId, variantId: item.variantId, sizeOptionId: item.sizeOptionId, quantity: item.quantity }));
  const order = await orderService.createOrder({
    customerId: userId,
    addressId: data.addressId,
    currency: checkout.currency,
    items,
    paymentMethod: "cod",
    codAdditionalCharge: Number(settings.cod.additionalCharge || 0),
    couponCode: checkout.couponCode
  });
  await Cart.updateOne({ userId }, { $set: { items: [] } });
  return order;
}

async function buildCheckoutForStripe(userId, data) {
  const checkout = await buildCartCheckout(userId, data);
  return checkout;
}

module.exports = { previewCheckout, createCodOrder, buildCheckoutForStripe };
