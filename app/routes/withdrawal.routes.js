
const express = require("express");
const router = express.Router();

const withdrawalController = require("../controllers/withdrawal.controller");

const {
  verifyToken,
  verifyAdmin,
} = require("../middleware/auth.middleware");

/* USER ROUTES */

router.post(
  "/create",
  verifyToken,
  withdrawalController.createWithdrawal
);

router.get(
  "/my",
  verifyToken,
  withdrawalController.getMyWithdrawals
);

/* ADMIN ROUTES */

router.get(
  "/admin/all",
  verifyToken,
  verifyAdmin,
  withdrawalController.getAllWithdrawals
);

router.patch(
  "/admin/:id/status",
  verifyToken,
  verifyAdmin,
  withdrawalController.updateWithdrawalStatus
);

module.exports = router;
