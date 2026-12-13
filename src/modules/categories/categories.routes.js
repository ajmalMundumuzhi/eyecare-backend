const express = require("express");
const controller = require("./categories.controller");
const { requireAdmin, optionalAdmin } = require("../../middleware/auth");

const router = express.Router();

router.get("/", optionalAdmin, controller.list);
router.get("/:id", optionalAdmin, controller.getById);
router.post("/", requireAdmin, controller.create);
router.patch("/:id", requireAdmin, controller.update);
router.delete("/:id", requireAdmin, controller.deactivate);

module.exports = router;