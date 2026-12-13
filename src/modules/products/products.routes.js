
const express = require("express");
const controller = require("./products.controller");
const { requireAdmin, optionalAdmin } = require("../../middleware/auth");
const upload = require("../../middleware/upload");

const router = express.Router();

router.get("/brands", controller.listBrands);
router.get("/", optionalAdmin, controller.list);

router.post(
  "/upload-image",
  requireAdmin,
  upload.array("images", 10),
  controller.uploadProductImage
);

router.get("/:id", optionalAdmin, controller.getById);

router.post("/", requireAdmin, controller.create);

router.patch("/:id", requireAdmin, controller.update);

router.delete("/:id", requireAdmin, controller.deactivate);

module.exports = router;