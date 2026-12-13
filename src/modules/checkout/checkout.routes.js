const express = require("express");
const controller = require("./checkout.controller");
const { requireCustomer } = require("../../middleware/auth");

const router = express.Router();

router.post("/preview", requireCustomer, controller.preview);
router.post("/create-order", requireCustomer, controller.createOrder);
router.post("/stripe-session", requireCustomer, controller.createStripeSession);
router.post("/paypal/create-order", requireCustomer, controller.createPaypalOrder);
router.post("/paypal/capture", requireCustomer, controller.capturePaypalOrder);
router.post("/paypal/cancel", requireCustomer, controller.cancelPaypalOrder);

module.exports = router;