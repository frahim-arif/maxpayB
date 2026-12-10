
const mongoose = require("mongoose");
const crypto = require("crypto");

const WalletOrder = require("../models/WalletOrder");
const User = require("../models/User");
const WalletTransaction = require("../models/WalletTransaction");
const Commission = require("../models/Commission");

const validateAmount = (amount) => {
  const value = Number(amount);

  return (
    Number.isFinite(value) &&
    value >= 1 &&
    value <= 100000 &&
    Math.round(value * 100) === value * 100
  );
};

/* USER: GET ACTIVE WALLET COMMISSION DETAILS */
exports.getWalletCommissionDetails = async (req, res) => {
  try {
    const rule = await Commission.findOne({
      service: "Wallet",
      operator: "All",
      status: "Active",
    }).lean();

    if (!rule) {
      return res.json({
        success: true,
        commissionType: "Percent",
        retailerCommission: 0,
      });
    }

    return res.json({
      success: true,
      commissionType: rule.commissionType,
      retailerCommission: Number(rule.retailerCommission || 0),
    });
  } catch (error) {
    console.error("Wallet Commission Details Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch wallet commission details",
    });
  }
};


/* USER: CREATE MANUAL QR REQUEST */
exports.createManualOrder = async (req, res) => {
  try {
    const amount = Number(req.body.amount);

    const paymentReference = String(
      req.body.paymentReference || ""
    ).trim();

    if (!validateAmount(amount)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid amount between ₹1 and ₹1,00,000",
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Payment screenshot is required",
      });
    }

    const user = await User.findById(req.user.id);

    if (!user || user.status !== "Active") {
      return res.status(403).json({
        success: false,
        message: "Active user account required",
      });
    }

    // Read commission rule configured by admin
    const commissionRule = await Commission.findOne({
      service: "Wallet",
      operator: "All",
      status: "Active",
    }).lean();

    let commissionAmount = 0;
    let commissionType = "Percent";
    let commissionRate = 0;

    if (commissionRule) {
      commissionType = commissionRule.commissionType;
      commissionRate = Number(
        commissionRule.retailerCommission || 0
      );

      if (commissionType === "Percent") {
        commissionAmount = Number(
          ((amount * commissionRate) / 100).toFixed(2)
        );
      } else {
        commissionAmount = Number(commissionRate.toFixed(2));
      }
    }

    const totalCredit = Number(
      (amount + commissionAmount).toFixed(2)
    );

    // Save commission snapshot with the payment request
    const order = await WalletOrder.create({
      userId: user._id,
      amount,
      commissionAmount,
      commissionType,
      commissionRate,
      totalCredit,
      merchantOrderId: `MANUAL-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`,
      paymentMethod: "ManualQR",
      paymentReference,
      paymentScreenshot: `/uploads/wallet-payments/${req.file.filename}`,
      status: "Pending",
    });

    return res.status(201).json({
      success: true,
      message: "Payment request submitted. Waiting for admin approval.",
      order,
      breakdown: {
        depositAmount: amount,
        commissionAmount,
        totalCredit,
      },
    });
  } catch (error) {
    console.error("Create Manual Payment Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to submit payment request",
    });
  }
};

/* USER: MY PAYMENT REQUESTS */
exports.getMyManualOrders = async (req, res) => {
  try {
    const orders = await WalletOrder.find({
      userId: req.user.id,
      paymentMethod: "ManualQR",
    }).sort({ createdAt: -1 });

    return res.json({
      success: true,
      orders,
    });
  } catch (error) {
    console.error("My Manual Orders Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch payment requests",
    });
  }
};

/* ADMIN: ALL MANUAL REQUESTS */
exports.getManualOrders = async (req, res) => {
  try {
    const filter = {
      paymentMethod: "ManualQR",
    };

    const { status } = req.query;

    if (
      status &&
      ["Pending", "Success", "Rejected"].includes(status)
    ) {
      filter.status = status;
    }

    const orders = await WalletOrder.find(filter)
      .populate("userId", "name email mobile")
      .populate("reviewedBy", "name email")
      .sort({ createdAt: -1 });

    return res.json({
      success: true,
      count: orders.length,
      orders,
    });
  } catch (error) {
    console.error("Admin Manual Orders Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch payment requests",
    });
  }
};


/* ADMIN: APPROVE REQUEST */
exports.approveManualOrder = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({
      success: false,
      message: "Invalid payment request ID",
    });
  }

  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async () => {
      const order = await WalletOrder.findOne({
        _id: req.params.id,
        paymentMethod: "ManualQR",
        status: "Pending",
      }).session(session);

      if (!order) {
        throw new Error("ORDER_NOT_PENDING");
      }

      const user = await User.findById(order.userId).session(session);

      if (!user) {
        throw new Error("USER_NOT_FOUND");
      }

      // Use the commission saved when the request was created.
      // Do NOT calculate commission again from the current admin rule.
      const depositAmount = Number(order.amount);
      const commissionAmount = Number(
        Number(order.commissionAmount || 0).toFixed(2)
      );

      const totalCredit = Number(
        (depositAmount + commissionAmount).toFixed(2)
      );

      const balanceBefore = Number(user.wallet || 0);

      const depositBalanceAfter = Number(
        (balanceBefore + depositAmount).toFixed(2)
      );

      const updatedUser = await User.findByIdAndUpdate(
        user._id,
        {
          $inc: {
            wallet: totalCredit,
          },
        },
        {
          new: true,
          session,
        }
      );

      if (!updatedUser) {
        throw new Error("WALLET_UPDATE_FAILED");
      }

      const transactions = [
        {
          userId: user._id,
          type: "Credit",
          service: "Wallet",
          amount: depositAmount,
          balanceBefore,
          balanceAfter: depositBalanceAfter,
          remark: `Manual QR deposit approved (${order.merchantOrderId})`,
          referenceId: order._id,
          performedBy: req.user?.id || null,
          idempotencyKey: `manualqr-${order._id}`,
        },
      ];

      if (commissionAmount > 0) {
        transactions.push({
          userId: user._id,
          type: "Commission",
          service: "Commission",
          amount: commissionAmount,
          balanceBefore: depositBalanceAfter,
          balanceAfter: Number(updatedUser.wallet),
          remark: `Wallet deposit commission (${order.merchantOrderId})`,
          referenceId: order._id,
          performedBy: req.user?.id || null,
          idempotencyKey: `manualqr-commission-${order._id}`,
        });
      }

      const createdTransactions = await WalletTransaction.create(
        transactions,
        {
          session,
          ordered: true,
        }
      );

      order.status = "Success";
      order.reviewedBy = req.user?.id || null;
      order.reviewRemark = String(
        req.body.remark || "Payment verified"
      ).trim();
      order.creditedAt = new Date();

      // Keep the final credited amount recorded on the order
      order.totalCredit = totalCredit;

      await order.save({ session });

      result = {
        order,
        wallet: Number(updatedUser.wallet),
        depositAmount,
        commissionAmount,
        totalCredit,
        transactions: createdTransactions,
      };
    });

    return res.json({
      success: true,
      message:
        result.commissionAmount > 0
          ? "Payment approved, deposit and commission credited"
          : "Payment approved and wallet credited",
      ...result,
    });
  } catch (error) {
    console.error("Approve Manual Order Error:", error);

    const status =
      error.message === "ORDER_NOT_PENDING"
        ? 409
        : error.message === "USER_NOT_FOUND"
        ? 404
        : 500;

    const message =
      error.message === "ORDER_NOT_PENDING"
        ? "This request is already processed or does not exist"
        : error.message === "USER_NOT_FOUND"
        ? "User not found"
        : "Failed to approve payment";

    return res.status(status).json({
      success: false,
      message,
    });
  } finally {
    await session.endSession();
  }
};
/* ADMIN: REJECT REQUEST */
exports.rejectManualOrder = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment request ID",
      });
    }

    const remark = String(req.body.remark || "").trim();

    if (!remark) {
      return res.status(400).json({
        success: false,
        message: "Rejection reason is required",
      });
    }

    const order = await WalletOrder.findOneAndUpdate(
      {
        _id: req.params.id,
        paymentMethod: "ManualQR",
        status: "Pending",
      },
      {
        $set: {
          status: "Rejected",
          reviewedBy: req.user?.id || null,
          reviewRemark: remark,
        },
      },
      {
        new: true,
      }
    );

    if (!order) {
      return res.status(409).json({
        success: false,
        message: "Request already processed or not found",
      });
    }

    return res.json({
      success: true,
      message: "Payment request rejected",
      order,
    });
  } catch (error) {
    console.error("Reject Manual Order Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to reject payment",
    });
  }
};
