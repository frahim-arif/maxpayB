const express = require("express");
const router = express.Router();

const bbpsController = require("../controllers/bbps.controller");

/* Categories */
router.get("/categories", bbpsController.getCategories);

/* Operators */
router.get("/operators", bbpsController.getOperators);

/* Operator Parameters */
router.get(
  "/operator-params/:operatorId",
  bbpsController.getOperatorParams
);

/* Fetch Bill */
router.post("/fetch", bbpsController.fetchBill);

/* Pay Bill */
router.post("/pay", bbpsController.payBill);

/* User BBPS History */
router.get("/history/:userId", bbpsController.getHistory);

module.exports = router;