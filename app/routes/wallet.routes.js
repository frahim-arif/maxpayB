
const express = require("express");
const router = express.Router();

const walletController = require("../controllers/wallet.controller");

const {
  verifyToken,
  verifyAdmin,
} = require("../middleware/auth.middleware");

/* USER WALLET HISTORY */
router.get(
  "/history",
  verifyToken,
  walletController.getWalletHistory
);




/* USER MONEY TRANSFER */

router.post(
  "/transfer/verify",
  verifyToken,
  walletController.verifyTransferReceiver
);

router.post(
  "/transfer",
  verifyToken,
  walletController.transferWalletMoney
);
router.get(
  "/balance",
  verifyToken,
  walletController.getWalletBalance
);
/* EXISTING FRONTEND COMPATIBILITY */
router.get(
  "/history/:userId",
  verifyToken,
  walletController.getWalletHistory
);

/* ADMIN ONLY ROUTES */
router.post(
  "/admin/add",
  verifyToken,
  verifyAdmin,
  walletController.addWalletMoney
);

router.post(
  "/admin/deduct",
  verifyToken,
  verifyAdmin,
  walletController.deductWalletMoney
);

router.get(
  "/admin/all",
  verifyToken,
  verifyAdmin,
  walletController.getAllWalletTransactions
);

module.exports = router;
