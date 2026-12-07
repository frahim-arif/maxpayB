
const express = require("express");
const router = express.Router();

const ownerEarningController = require("../controllers/ownerEarning.controller");

// Owner earning summary
router.get(
  "/summary",
  ownerEarningController.getOwnerEarningSummary
);

// Owner earning history
router.get(
  "/all",
  ownerEarningController.getOwnerEarningHistory
);

module.exports = router;
