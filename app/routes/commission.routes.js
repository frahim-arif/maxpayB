const express = require("express");
const router = express.Router();

const commissionController = require("../controllers/commission.controller");

router.post("/create", commissionController.createCommission);
router.get("/all", commissionController.getCommissions);
router.get("/retailer-rules", commissionController.getRetailerCommissionRules);

module.exports = router;