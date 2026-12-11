
const express = require("express");
const router = express.Router();

const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const User = require("../models/User");
const Recharge = require("../models/Recharge");
const DmtTransaction = require("../models/dmt.model");
const BbpsTransaction = require("../models/bbps.model");
const WalletTransaction = require("../models/WalletTransaction");

const adminController = require("../controllers/admin.controller");
const paymentSettingController = require("../controllers/paymentSetting.controller");
const manualPaymentController = require("../controllers/manualPayment.controller");

// Admin QR image upload
const qrUpload = require("../middleware/qrUpload.middleware");

// Authentication middleware
const {
  verifyToken,
  verifyAdmin,
} = require("../middleware/auth.middleware");

/* ======================================
   ADMIN LOGIN
   PUBLIC ROUTE
====================================== */

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string" ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    const admin = await User.findOne({
      email: email.trim().toLowerCase(),
      role: "admin",
    });

    if (!admin) {
      return res.status(401).json({
        success: false,
        message: "Admin account not found",
      });
    }

    if (admin.status !== "Active") {
      return res.status(403).json({
        success: false,
        message: "Admin account is not active",
      });
    }

    if (!admin.password) {
      return res.status(401).json({
        success: false,
        message: "Admin password is not configured",
      });
    }

    const isMatch = await bcrypt.compare(
      password,
      admin.password
    );

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid password",
      });
    }

    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is not configured");
    }

    const token = jwt.sign(
      {
        id: admin._id,
        email: admin.email,
        role: admin.role,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "7d",
      }
    );

    return res.status(200).json({
      success: true,
      message: "Admin Login Successful",
      token,
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        status: admin.status,
      },
    });
  } catch (error) {
    console.error("Admin Login Error:", error);

    return res.status(500).json({
      success: false,
      message: "Admin login failed",
    });
  }
});

/* ======================================
   PROTECT ALL ROUTES BELOW
   ADMIN AUTHENTICATION REQUIRED
====================================== */

router.use(verifyToken, verifyAdmin);

/* ======================================
   MANUAL QR PAYMENT REQUESTS
====================================== */

// Get all manual payment orders
router.get(
  "/wallet/manual-orders",
  manualPaymentController.getManualOrders
);

// Approve manual payment
router.patch(
  "/wallet/manual-orders/:id/approve",
  manualPaymentController.approveManualOrder
);

// Reject manual payment
router.patch(
  "/wallet/manual-orders/:id/reject",
  manualPaymentController.rejectManualOrder
);

/* ======================================
   ADMIN PAYMENT / QR SETTINGS
====================================== */

// Get payment settings
router.get(
  "/payment-settings",
  paymentSettingController.getAdminPaymentSetting
);

// Update UPI ID, payee name and payment status
router.put(
  "/payment-settings",
  paymentSettingController.updateAdminPaymentSetting
);

// Upload or replace QR image
router.post(
  "/payment-settings/qr",
  qrUpload.single("qrImage"),
  paymentSettingController.uploadPaymentQR
);

/* ======================================
   DASHBOARD STATS
====================================== */

router.get("/stats", async (req, res) => {
  try {
    const totalUsers = await User.countDocuments({
      role: "user",
    });

    const totalTransactions =
      await WalletTransaction.countDocuments();

    const rechargeAgg = await Recharge.aggregate([
      {
        $match: {
          status: "Success",
        },
      },
      {
        $group: {
          _id: null,
          totalRechargeAmount: {
            $sum: "$amount",
          },
          totalRechargeProfit: {
            $sum: "$profit",
          },
        },
      },
    ]);

    const dmtAgg = await DmtTransaction.aggregate([
      {
        $group: {
          _id: null,
          totalDmtAmount: {
            $sum: "$amount",
          },
        },
      },
    ]);

    const bbpsAgg = await BbpsTransaction.aggregate([
      {
        $group: {
          _id: null,
          totalBbpsAmount: {
            $sum: "$amount",
          },
        },
      },
    ]);

    const walletAgg = await User.aggregate([
      {
        $group: {
          _id: null,
          totalWalletBalance: {
            $sum: "$wallet",
          },
        },
      },
    ]);

    const totalRechargeAmount =
      rechargeAgg[0]?.totalRechargeAmount || 0;

    const totalRechargeProfit =
      rechargeAgg[0]?.totalRechargeProfit || 0;

    const totalDmtAmount =
      dmtAgg[0]?.totalDmtAmount || 0;

    const totalBbpsAmount =
      bbpsAgg[0]?.totalBbpsAmount || 0;

    const totalWalletBalance =
      walletAgg[0]?.totalWalletBalance || 0;

    const totalRevenue = totalRechargeProfit;

    return res.status(200).json({
      success: true,
      stats: {
        totalUsers,
        totalTransactions,
        totalRechargeAmount,
        totalRechargeProfit,
        totalDmtAmount,
        totalBbpsAmount,
        totalWalletBalance,
        totalRevenue,
      },
    });
  } catch (error) {
    console.error("Admin Stats Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch dashboard statistics",
    });
  }
});

/* ======================================
   GET ALL USERS
====================================== */

router.get("/users", async (req, res) => {
  try {
    const users = await User.find()
      .select("-password")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      users,
    });
  } catch (error) {
    console.error("Get Users Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch users",
    });
  }
});

/* ======================================
   GET CUSTOMER DETAILS
====================================== */

router.get("/user/:id/details", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    const user = await User.findOne({
      _id: id,
      role: "user",
    }).select("-password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    const [walletTransactions, recharges] = await Promise.all([
      WalletTransaction.find({ userId: id })
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),

      Recharge.find({ userId: id })
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
    ]);

    return res.status(200).json({
      success: true,
      user,
      walletTransactions,
      recharges,
    });
  } catch (error) {
    console.error("Customer Details Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch customer details",
    });
  }
});

/* ======================================
   BLOCK / UNBLOCK CUSTOMER
====================================== */

router.patch("/user/:id/status", async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    if (!["Active", "Blocked"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be Active or Blocked",
      });
    }

    const user = await User.findOneAndUpdate(
      {
        _id: id,
        role: "user",
      },
      {
        $set: { status },
      },
      {
        new: true,
        runValidators: true,
      }
    ).select("-password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: `Customer ${
        status === "Blocked" ? "blocked" : "activated"
      } successfully`,
      user,
    });
  } catch (error) {
    console.error("Customer Status Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update customer status",
    });
  }
});

/* ======================================
   ADMIN WALLET CREDIT / DEBIT
====================================== */

router.post("/user/:id/wallet", async (req, res) => {
  let session;

  try {
    const { id } = req.params;
    const { type, amount, remark } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    if (!["Credit", "Debit"].includes(type)) {
      return res.status(400).json({
        success: false,
        message: "Type must be Credit or Debit",
      });
    }

    const walletAmount = Number(amount);

    if (
      !Number.isFinite(walletAmount) ||
      walletAmount <= 0 ||
      !Number.isSafeInteger(Math.round(walletAmount * 100)) ||
      Math.round(walletAmount * 100) !== walletAmount * 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid amount with maximum 2 decimal places",
      });
    }

    if (walletAmount > 1000000) {
      return res.status(400).json({
        success: false,
        message: "Maximum single wallet adjustment is ₹10,00,000",
      });
    }

    if (
      typeof remark !== "string" ||
      !remark.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter a wallet adjustment reason",
      });
    }

    if (!req.user?.id) {
      return res.status(401).json({
        success: false,
        message: "Admin authentication required",
      });
    }

    session = await mongoose.startSession();

    let result;

    await session.withTransaction(async () => {
      const user = await User.findOne({
        _id: id,
        role: "user",
      }).session(session);

      if (!user) {
        const error = new Error("Customer not found");
        error.statusCode = 404;
        throw error;
      }

      const balanceBefore = Number(user.wallet || 0);

      if (type === "Debit" && balanceBefore < walletAmount) {
        const error = new Error("Insufficient wallet balance");
        error.statusCode = 400;
        throw error;
      }

      const balanceAfter =
        type === "Credit"
          ? balanceBefore + walletAmount
          : balanceBefore - walletAmount;

      const updatedUser = await User.findOneAndUpdate(
        {
          _id: id,
          role: "user",
          ...(type === "Debit"
            ? { wallet: { $gte: walletAmount } }
            : {}),
        },
        {
          $inc: {
            wallet:
              type === "Credit"
                ? walletAmount
                : -walletAmount,
          },
        },
        {
          new: true,
          session,
          runValidators: true,
        }
      ).select("-password");

      if (!updatedUser) {
        const error = new Error(
          "Wallet update failed. Please refresh and try again."
        );
        error.statusCode = 409;
        throw error;
      }

      const transaction = await WalletTransaction.create(
        [
          {
            userId: id,
            type,
            service: "Wallet",
            amount: walletAmount,
            balanceBefore,
            balanceAfter,
            remark: remark.trim(),
            performedBy: req.user.id,
          },
        ],
        { session }
      );

      result = {
        user: updatedUser,
        transaction: transaction[0],
      };
    });

    return res.status(200).json({
      success: true,
      message: `Wallet ${
        type === "Credit" ? "credited" : "debited"
      } successfully`,
      user: result.user,
      transaction: result.transaction,
    });
  } catch (error) {
    console.error("Admin Wallet Adjustment Error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Wallet adjustment failed",
    });
  } finally {
    if (session) {
      await session.endSession();
    }
  }
});

/* ======================================
   DELETE USER
====================================== */

router.delete("/user/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (user.role === "admin") {
      return res.status(403).json({
        success: false,
        message: "Admin account cannot be deleted here",
      });
    }

    await User.findByIdAndDelete(id);

    return res.status(200).json({
      success: true,
      message: "User Deleted",
    });
  } catch (error) {
    console.error("Delete User Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete user",
    });
  }
});

/* ======================================
   ALL RECHARGES
====================================== */

router.get("/recharges", async (req, res) => {
  try {
    const recharges = await Recharge.find()
      .populate("userId", "name email mobile")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      recharges,
    });
  } catch (error) {
    console.error("Admin Recharges Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch recharges",
    });
  }
});

/* ======================================
   ALL DMT TRANSACTIONS
====================================== */

router.get("/dmt", async (req, res) => {
  try {
    const transactions = await DmtTransaction.find()
      .populate("userId", "name email mobile")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      transactions,
    });
  } catch (error) {
    console.error("Admin DMT Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch DMT transactions",
    });
  }
});

/* ======================================
   ALL BBPS TRANSACTIONS
====================================== */

router.get("/bbps", async (req, res) => {
  try {
    const transactions = await BbpsTransaction.find()
      .populate("userId", "name email mobile")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      transactions,
    });
  } catch (error) {
    console.error("Admin BBPS Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch BBPS transactions",
    });
  }
});

/* ======================================
   ALL WALLET TRANSACTIONS
====================================== */

router.get("/wallet", async (req, res) => {
  try {
    const history = await WalletTransaction.find()
      .populate("userId", "name email mobile")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      history,
    });
  } catch (error) {
    console.error("Admin Wallet Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch wallet transactions",
    });
  }
});

/* ======================================
   RESET ADMIN PASSWORD
====================================== */

router.post(
  "/reset-password",
  adminController.resetAdminPassword
);

/* ======================================
   UPDATE ADMIN PROFILE
====================================== */

router.put(
  "/profile",
  adminController.updateAdminProfile
);

/* ======================================
   EXPORT ROUTER
====================================== */

module.exports = router;
