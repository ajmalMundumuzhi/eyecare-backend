const test = require("node:test");
const assert = require("node:assert/strict");
process.env.JWT_SECRET = process.env.JWT_SECRET || "smoke-test-secret-that-is-long-enough-123456";

test("Express app loads and mounts the expanded backend modules", () => {
  const app = require("../src/app");
  assert.equal(typeof app, "function");
});

test("coupon schema accepts a configured campaign and rejects percentage above 100", () => {
  const { createCouponSchema } = require("../src/modules/coupons/coupons.validation");
  const good = createCouponSchema.parse({ code: "welcome10", discountType: "percent", discountAmount: 10 });
  assert.equal(good.code, "WELCOME10");
  assert.throws(() => createCouponSchema.parse({ code: "bad", discountType: "percent", discountAmount: 101 }));
});

test("offer schema validates bundle configuration", () => {
  const { createOfferSchema } = require("../src/modules/offers/offers.validation");
  assert.throws(() => createOfferSchema.parse({ name: "Bundle", offerType: "bundle", applicableProductIds: [] }));
});

test("membership tier schema constrains member discount percentage", () => {
  const { createSchema } = require("../src/modules/membership/membership.validation");
  assert.throws(() => createSchema.parse({ name: "Gold", slug: "gold", discountPercentage: 110 }));
});

test("bundle and BOGO pricing computes deterministic discounts", async () => {
  const Offer = require("../src/models/Offer");
  const pricing = require("../src/services/pricing.service");
  const originalFind = Offer.find;
  try {
    Offer.find = () => ({ sort: () => ({ lean: async () => [{
      _id: "bundle-test", name: "Two for 150", offerType: "bundle", bundleQuantity: 2, bundlePrice: 150,
      applicableProductIds: ["product-a", "product-b"], applicableCategoryIds: [], isActive: true
    }] }) });
    const result = await pricing.calculateCartOfferDiscount([
      { productId: "product-a", quantity: 1, unitPriceAUD: 100 },
      { productId: "product-b", quantity: 1, unitPriceAUD: 80 }
    ]);
    assert.equal(result.discount, 30);
    assert.equal(result.applied.length, 1);
  } finally {
    Offer.find = originalFind;
  }
});
