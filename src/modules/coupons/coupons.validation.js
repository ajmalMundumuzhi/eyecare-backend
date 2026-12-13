const { z } = require("zod");
const id = z.string().regex(/^[a-fA-F0-9]{24}$/);
const couponFields = {
  code: z.string().trim().min(2).max(40).transform(v => v.toUpperCase()),
  name: z.string().trim().max(120).optional().default(""),
  description: z.string().trim().max(1000).optional().default(""),
  discountType: z.enum(["percent", "fixed"]),
  discountAmount: z.coerce.number().positive(),
  maximumDiscountAmount: z.coerce.number().nonnegative().nullable().optional().default(null),
  minimumOrderAmount: z.coerce.number().nonnegative().optional().default(0),
  visibility: z.enum(["public", "private"]).optional().default("public"),
  startsAt: z.coerce.date().nullable().optional().default(null),
  expiryDate: z.coerce.date().nullable().optional().default(null),
  usageLimit: z.coerce.number().int().positive().nullable().optional().default(null),
  perCustomerLimit: z.coerce.number().int().positive().optional().default(1),
  firstOrderOnly: z.boolean().optional().default(false),
  applicableProductIds: z.array(id).optional().default([]),
  applicableCategoryIds: z.array(id).optional().default([]),
  allowedCustomerIds: z.array(id).optional().default([]),
  isActive: z.boolean().optional().default(true)
};
const createCouponSchema = z.object(couponFields).strict().refine(d => d.discountType !== "percent" || d.discountAmount <= 100, { message: "Percentage discount cannot exceed 100" }).refine(d => !d.startsAt || !d.expiryDate || d.startsAt < d.expiryDate, { message: "Coupon start date must be before expiry date" });
const updateCouponSchema = z.object(Object.fromEntries(Object.entries(couponFields).map(([k,v]) => [k,v.optional()]))).strict().refine(d => Object.keys(d).length > 0, { message: "Provide at least one field to update" });
const validateCouponSchema = z.object({ code: z.string().trim().min(1).transform(v => v.toUpperCase()), orderAmount: z.coerce.number().nonnegative(), items: z.array(z.object({ productId: id, categoryId: id.optional() })).optional().default([]) }).strict();
module.exports = { createCouponSchema, updateCouponSchema, validateCouponSchema };
