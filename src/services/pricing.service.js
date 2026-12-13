const Offer = require("../models/Offer");

function isCurrentlyActive(offer, now = new Date()) {
  return Boolean(offer && offer.isActive !== false && (!offer.startsAt || offer.startsAt <= now) && (!offer.endsAt || offer.endsAt > now));
}

async function findProductOffer(product) {
  const now = new Date();
  if (product.offerId) {
    const assigned = await Offer.findById(product.offerId).lean();
    if (isCurrentlyActive(assigned, now) && (assigned.maxUses == null || assigned.usageCount < assigned.maxUses)) return assigned;
  }
  if (!product.categoryId) return null;
  return Offer.findOne({
    isActive: true,
    offerType: "discount",
    applicableCategoryIds: product.categoryId,
    $and: [
      { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
      { $or: [{ endsAt: null }, { endsAt: { $gt: now } }] }
    ]
  }).sort({ priority: -1, createdAt: -1 }).lean();
}

async function priceProductUnit(product, originalPrice) {
  const offer = await findProductOffer(product);
  const price = Number(originalPrice);
  if (!offer || offer.offerType !== "discount") return { price, originalPrice: price, offerId: offer?._id || null, offerName: offer?.name || null, offerApplied: false };
  let reduction = 0;
  if (Number(offer.discountPercentage) > 0) reduction = price * Number(offer.discountPercentage) / 100;
  else if (Number(offer.discountAmount) > 0) reduction = Number(offer.discountAmount);
  const finalPrice = Math.max(0, Math.round((price - Math.min(price, reduction) + Number.EPSILON) * 100) / 100);
  return { price: finalPrice, originalPrice: price, offerId: offer._id, offerName: offer.name, offerApplied: finalPrice < price };
}


async function calculateCartOfferDiscount(items) {
  const now = new Date();
  const offers = await Offer.find({ offerType: { $in: ["bundle", "bogo"] }, isActive: true, $and: [{ $or: [{ startsAt: null }, { startsAt: { $lte: now } }] }, { $or: [{ endsAt: null }, { endsAt: { $gt: now } }] }] }).sort({ priority: -1, createdAt: -1 }).lean();
  const remaining = items.map(item => Math.max(0, Number(item.quantity || 0)));
  const eligibleOffers = offers.filter(offer => offer.maxUses == null || Number(offer.usageCount || 0) < Number(offer.maxUses));
  let discount = 0;
  const applied = [];
  for (const offer of eligibleOffers) {
    const productSet = new Set((offer.applicableProductIds || []).map(String));
    const categorySet = new Set((offer.applicableCategoryIds || []).map(String));
    const indexes = items.map((item, index) => ({ item, index })).filter(({ item, index }) => remaining[index] > 0 && ((productSet.size && productSet.has(String(item.productId))) || (categorySet.size && item.categoryId && categorySet.has(String(item.categoryId)))));
    const groupSize = Math.max(2, Number(offer.bundleQuantity || 2));
    const available = indexes.reduce((sum, entry) => sum + remaining[entry.index], 0);
    const groups = Math.floor(available / groupSize);
    if (!groups) continue;
    let offerDiscount = 0;
    for (let group = 0; group < groups; group++) {
      const chosen = [];
      for (let unit = 0; unit < groupSize; unit++) {
        const candidate = indexes.filter(entry => remaining[entry.index] > 0).sort((a,b) => Number(b.item.unitPriceAUD || b.item.price || 0)-Number(a.item.unitPriceAUD || a.item.price || 0))[0];
        if (!candidate) break;
        remaining[candidate.index] -= 1;
        chosen.push(Number(candidate.item.unitPriceAUD || candidate.item.price || 0));
      }
      if (chosen.length !== groupSize) break;
      if (offer.offerType === "bundle") {
        offerDiscount += Math.max(0, chosen.reduce((sum, price) => sum + price, 0) - Number(offer.bundlePrice || 0));
      } else {
        const freeUnit = Math.min(...chosen);
        const percentage = offer.discountPercentage == null ? 100 : Number(offer.discountPercentage);
        offerDiscount += freeUnit * Math.max(0, Math.min(100, percentage)) / 100;
      }
    }
    if (offerDiscount > 0) {
      discount += offerDiscount;
      applied.push({ offerId: offer._id, name: offer.name, type: offer.offerType, discount: Number(offerDiscount.toFixed(2)) });
    }
  }
  return { discount: Number(discount.toFixed(2)), applied };
}


async function recordOfferUsage(offerIds, session = null) {
  for (const id of [...new Set((offerIds || []).filter(Boolean).map(String))]) {
    const offer = await Offer.findById(id).session(session);
    if (!offer || offer.isActive === false) throw Object.assign(new Error("A promotion is no longer active"), { statusCode: 409 });
    if (offer.maxUses != null && Number(offer.usageCount || 0) >= Number(offer.maxUses)) throw Object.assign(new Error("Promotion usage limit has been reached"), { statusCode: 409 });
    const previous = Number(offer.usageCount || 0);
    const result = await Offer.updateOne({ _id: id, usageCount: previous }, { $inc: { usageCount: 1 } }, { session });
    if (result.modifiedCount !== 1) throw Object.assign(new Error("Promotion usage changed; please retry checkout"), { statusCode: 409 });
  }
}

async function releaseOfferUsage(offerIds, session = null) {
  for (const id of [...new Set((offerIds || []).filter(Boolean).map(String))]) {
    await Offer.updateOne({ _id: id, usageCount: { $gt: 0 } }, { $inc: { usageCount: -1 } }, { session });
  }
}

module.exports = { findProductOffer, priceProductUnit, calculateCartOfferDiscount, recordOfferUsage, releaseOfferUsage };
