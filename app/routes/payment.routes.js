
const express = require("express");
const router = express.Router();

const paymentSettingController = require("../controllers/paymentSetting.controller");
const manualPaymentController = require("../controllers/manualPayment.controller");

const {
  verifyToken,
  verifyAdmin,
} = require("../middleware/auth.middleware");

// Existing middleware: user payment screenshots
const upload = require("../middleware/upload.middleware");

// Separate middleware: Admin QR image upload
const qrUpload = require("../middleware/paymentQrUpload.middleware");

/* ======================================
   PUBLIC QR DETAILS
====================================== */

router.get(
  "/wallet/qr-details",
  paymentSettingController.getPublicPaymentSetting
);

/* ======================================
   USER: WALLET COMMISSION DETAILS
====================================== */

router.get(
  "/wallet/commission-details",
  verifyToken,
  manualPaymentController.getWalletCommissionDetails
);

/* ======================================
   USER: MANUAL QR PAYMENT
====================================== */

router.post(
  "/wallet/manual-order",
  verifyToken,
  upload.single("screenshot"),
  manualPaymentController.createManualOrder
);

/* ======================================
   USER: PAYMENT HISTORY
====================================== */

router.get(
  "/wallet/my-orders",
  verifyToken,
  manualPaymentController.getMyManualOrders
);

/* ======================================
   ADMIN: PAYMENT SETTINGS
====================================== */

// Get payment settings
router.get(
  "/admin/payment-settings",
  verifyToken,
  verifyAdmin,
  paymentSettingController.getAdminPaymentSetting
);

// Update UPI ID, Payee Name and Active Status
router.put(
  "/admin/payment-settings",
  verifyToken,
  verifyAdmin,
  paymentSettingController.updateAdminPaymentSetting
);

// Upload / Replace QR Image
router.post(
  "/admin/payment-settings/qr",
  verifyToken,
  verifyAdmin,
  qrUpload.single("qrImage"),
  paymentSettingController.uploadPaymentQR
);

/* ======================================
   ADMIN: ALL MANUAL PAYMENT REQUESTS
====================================== */

router.get(
  "/admin/manual-orders",
  verifyToken,
  verifyAdmin,
  manualPaymentController.getManualOrders
);

/* ======================================
   ADMIN: APPROVE PAYMENT
====================================== */

router.post(
  "/admin/manual-orders/:id/approve",
  verifyToken,
  verifyAdmin,
  manualPaymentController.approveManualOrder
);

/* ======================================
   ADMIN: REJECT PAYMENT
====================================== */

router.post(
  "/admin/manual-orders/:id/reject",
  verifyToken,
  verifyAdmin,
  manualPaymentController.rejectManualOrder
);

/* ======================================
   DISABLE DEMO PAYMENT
====================================== */

router.post("/wallet/demo-add", (req, res) => {
  return res.status(410).json({
    success: false,
    message: "Demo wallet payment is disabled",
  });
});

module.exports = router;
