const express = require("express");
const router = express.Router();

const rechargeController = require(
  "../controllers/recharge.controller"
);

// CREATE RECHARGE
router.post("/create", rechargeController.createRecharge);

// USER RECHARGE HISTORY
router.get("/history/:userId", rechargeController.getRechargeHistory);

// ADMIN ALL RECHARGES
router.get("/all", rechargeController.getAllRecharges);

// OPERATOR LOOKUP
router.get("/operator/:mobile", rechargeController.getOperator);

module.exports = router;