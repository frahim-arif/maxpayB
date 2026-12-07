
const mongoose = require("mongoose");
const crypto = require("crypto");

const WalletOrder = require("../models/WalletOrder");
const User = require("../models/User");
const WalletTransaction = require("../models/WalletTransaction");

const validateAmount = (amount) => {
  const value = Number(amount);

  return (
    Number.isFinite(value) &&
    value >= 1 &&
    value <= 100000 &&
    Math.round(value * 100) === value * 100
  );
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

    const order = await WalletOrder.create({
      userId: user._id,
      amount,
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

      const balanceBefore = Number(user.wallet || 0);

      const updatedUser = await User.findByIdAndUpdate(
        user._id,
        {
          $inc: {
            wallet: order.amount,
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

      const [transaction] = await WalletTransaction.create(
        [
          {
            userId: user._id,
            type: "Credit",
            service: "Wallet",
            amount: order.amount,
            balanceBefore,
            balanceAfter: updatedUser.wallet,
            remark: `Manual QR payment approved (${order.merchantOrderId})`,
            referenceId: order._id,
           performedBy: req.user?.id || null,
            idempotencyKey: `manualqr-${order._id}`,
          },
        ],
        { session }
      );

      order.status = "Success";
      order.reviewedBy = req.user?.id || null;
      order.reviewRemark = String(req.body.remark || "Payment verified").trim();
      order.creditedAt = new Date();
      await order.save({ session });

      result = {
        order,
        wallet: updatedUser.wallet,
        transaction,
      };
    });

    return res.json({
      success: true,
      message: "Payment approved and wallet credited",
      ...result,
    });
  } catch (error) {
    console.error("Approve Manual Order Error:", error);

    const status =
      error.message === "ORDER_NOT_PENDING" ? 409 :
      error.message === "USER_NOT_FOUND" ? 404 : 500;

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
