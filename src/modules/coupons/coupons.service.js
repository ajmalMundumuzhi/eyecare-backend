const mongoose = require("mongoose");
const repository = require("./coupons.repository");
const Coupon = require("../../models/Coupon");
const Order = require("../../models/Order");
const CouponRedemption = require("../../models/CouponRedemption");
function makeError(message, statusCode = 400) { return Object.assign(new Error(message), { statusCode }); }
async function listCoupons(includeAll = false) {
  return repository.findAll(includeAll ? {} : { isActive: true, visibility: "public", $and: [{ $or: [{ startsAt: null }, { startsAt: { $lte: new Date() } }] }, { $or: [{ expiryDate: null }, { expiryDate: { $gt: new Date() } }] }] });
}
async function getCoupon(id) { if (!mongoose.isValidObjectId(id)) throw makeError("Invalid coupon ID"); const coupon = await repository.findById(id); if (!coupon) throw makeError("Coupon not found",404); return coupon; }
function validateDiscount(type, amount) { if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) throw makeError("Discount amount must be greater than zero"); if (type === "percent" && Number(amount) > 100) throw makeError("Percentage discount cannot exceed 100"); }
async function createCoupon(data) { validateDiscount(data.discountType,data.discountAmount); if (await repository.findByCode(data.code)) throw makeError("Coupon code already exists",409); return repository.create(data); }
async function updateCoupon(id,data) { const current=await getCoupon(id); validateDiscount(data.discountType||current.discountType,data.discountAmount??current.discountAmount); if(data.code){const existing=await repository.findByCode(data.code);if(existing&&existing._id.toString()!==id)throw makeError("Coupon code already exists",409);} return repository.update(id,data); }
async function deleteCoupon(id) { const coupon=await getCoupon(id); const used=await CouponRedemption.exists({couponId:coupon._id}); if(used) return repository.update(id,{isActive:false}); return repository.remove(id); }
async function validateCoupon(code, orderAmount, context = {}) {
  const coupon=await repository.findByCode(String(code||"").trim().toUpperCase());
  const now=new Date();
  if(!coupon||!coupon.isActive)throw makeError("Invalid or inactive coupon");
  if(coupon.startsAt&&coupon.startsAt>now)throw makeError("Coupon is not active yet");
  if(coupon.expiryDate&&coupon.expiryDate<=now)throw makeError("Coupon has expired");
  if(Number(orderAmount)<Number(coupon.minimumOrderAmount||0))throw makeError(`Minimum order amount is ${coupon.minimumOrderAmount}`);
  if(coupon.usageLimit!=null&&coupon.usageCount>=coupon.usageLimit)throw makeError("Coupon usage limit has been reached");
  if(context.customerId&&coupon.perCustomerLimit){const customerUses=await CouponRedemption.countDocuments({couponId:coupon._id,customerId:context.customerId});if(customerUses>=coupon.perCustomerLimit)throw makeError("You have already used this coupon the maximum number of times");}
  if(coupon.allowedCustomerIds?.length){if(!context.customerId||!coupon.allowedCustomerIds.some(id=>id.toString()===String(context.customerId)))throw makeError("You are not eligible for this coupon",403);}
  if(coupon.firstOrderOnly&&context.customerId){const prior=await Order.exists({customerId:context.customerId,$or:[{paymentStatus:"paid"},{status:{$in:["confirmed","processing","shipped","delivered"]}}]});if(prior)throw makeError("This coupon is only valid on your first order");}
  let eligibleAmount=Number(orderAmount);
  const hasProductRules=Boolean(coupon.applicableProductIds?.length);
  const hasCategoryRules=Boolean(coupon.applicableCategoryIds?.length);
  if(hasProductRules||hasCategoryRules){
    const products=new Set((coupon.applicableProductIds||[]).map(String));
    const categories=new Set((coupon.applicableCategoryIds||[]).map(String));
    const eligible=(context.items||[]).filter(item=>(hasProductRules&&products.has(String(item.productId)))||(hasCategoryRules&&item.categoryId&&categories.has(String(item.categoryId))));
    if(!eligible.length)throw makeError("Coupon does not apply to the selected products");
    eligibleAmount=eligible.reduce((sum,item)=>sum+Number(item.subtotalAUD||0),0);
    eligibleAmount=Math.min(Number(orderAmount),eligibleAmount);
  }
  let discount=coupon.discountType==="percent"?eligibleAmount*coupon.discountAmount/100:coupon.discountAmount;
  if(coupon.maximumDiscountAmount!=null)discount=Math.min(discount,coupon.maximumDiscountAmount);
  discount=Math.min(Math.max(0,discount),eligibleAmount);
  return { couponId:coupon._id, code:coupon.code, discountType:coupon.discountType, discountAmount:coupon.discountAmount, calculatedDiscount:Number(discount.toFixed(2)), finalAmount:Number(Math.max(0,eligibleAmount-discount).toFixed(2)), minimumOrderAmount:coupon.minimumOrderAmount, maximumDiscountAmount:coupon.maximumDiscountAmount };
}
async function recordRedemption(couponId,customerId,orderId,session=null){
  if(!couponId||!customerId||!orderId)return;
  const coupon=await Coupon.findById(couponId).session(session);
  if(!coupon||!coupon.isActive)throw makeError("Coupon is no longer available",409);
  if(coupon.usageLimit!=null&&coupon.usageCount>=coupon.usageLimit)throw makeError("Coupon usage limit has been reached",409);
  const customerUses=await CouponRedemption.countDocuments({couponId,customerId}).session(session);
  if(coupon.perCustomerLimit&&customerUses>=coupon.perCustomerLimit)throw makeError("Customer coupon usage limit has been reached",409);
  coupon.usageCount+=1;
  await coupon.save({session});
  await CouponRedemption.create([{couponId,customerId,orderId}],{session});
  return coupon;
}
async function releaseRedemption(orderId,session=null){
  const redemption=await CouponRedemption.findOne({orderId}).session(session);
  if(!redemption)return false;
  await CouponRedemption.deleteOne({_id:redemption._id},{session});
  await Coupon.updateOne({_id:redemption.couponId,usageCount:{$gt:0}},{$inc:{usageCount:-1}},{session});
  return true;
}

module.exports={listCoupons,getCoupon,createCoupon,updateCoupon,deleteCoupon,validateCoupon,recordRedemption,releaseRedemption};
