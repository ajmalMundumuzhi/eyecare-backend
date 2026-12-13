
const service = require("./checkout.service");
const {
  checkoutPreviewSchema,
  createCheckoutSchema
} = require("./checkout.validation");
const stripeCheckoutService = require("./stripe.checkout.service");
const paypalCheckoutService = require("./paypal.checkout.service");

function handleError(res, error) {
  const status =
    error.statusCode ||
    (error.name === "ValidationError" ? 400 :
    error.name === "CastError" ? 400 :
    error.code === 11000 ? 409 : 500);

  return res.status(status).json({
    success: false,
    message:
      status === 500
        ? "Internal server error"
        : error.message
  });
}

async function preview(req, res) {
  try {
    const data = checkoutPreviewSchema.parse(req.body);

    const result = await service.previewCheckout(
      req.user.id,
      data
    );

    return res.json({
      success: true,
      data: result
    });
  } catch (error) {
    return handleError(res, error);
  }
}

async function createOrder(req, res) {
  try {
    const data = createCheckoutSchema.parse(req.body);

    const order = await service.createCodOrder(
      req.user.id,
      data
    );

    return res.status(201).json({
      success: true,
      message: "COD order created successfully",
      data: order
    });
  } catch (error) {
    return handleError(res, error);
  }
}

async function createStripeSession(req, res) {
  try {
    const data = checkoutPreviewSchema.parse(req.body);

    const result = await stripeCheckoutService.createStripeCheckout(
      req.user.id,
      data
    );

    return res.status(201).json({
      success: true,
      message: "Stripe Checkout Session created successfully",
      data: result
    });
  } catch (error) {
  return handleError(res, error);
}
}

async function createPaypalOrder(req,res) {
  try { const data=checkoutPreviewSchema.parse(req.body); return res.status(201).json({success:true,data:await paypalCheckoutService.createPaypalOrder(req.user.id,data)}); }
  catch(error){return handleError(res,error);}
}

async function capturePaypalOrder(req,res) {
  try { const data=require("zod").z.object({paypalOrderId:require("zod").z.string().trim().min(1)}).parse(req.body); return res.json({success:true,data:await paypalCheckoutService.capturePaypalOrder(req.user.id,data.paypalOrderId)}); }
  catch(error){return handleError(res,error);}
}

async function cancelPaypalOrder(req,res) {
  try { const data=require("zod").z.object({paypalOrderId:require("zod").z.string().trim().min(1)}).parse(req.body); return res.json({success:true,data:await paypalCheckoutService.cancelPaypalOrder(req.user.id,data.paypalOrderId)}); }
  catch(error){return handleError(res,error);}
}

module.exports = {
  cancelPaypalOrder,
  createPaypalOrder,
  capturePaypalOrder,
  preview,
  createOrder,
  createStripeSession
};
