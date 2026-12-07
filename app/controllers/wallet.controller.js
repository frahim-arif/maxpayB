
const mongoose = require("mongoose");

const User = require("../models/User");
const WalletTransaction = require("../models/WalletTransaction");

/* ======================================
   VALIDATE AMOUNT
====================================== */

const validateAmount = (amount) => {
  const value = Number(amount);

  return (
    Number.isFinite(value) &&
    value > 0 &&
    Math.abs(value * 100 - Math.round(value * 100)) < 0.000001
  );
};


/* ======================================
   ADMIN ADD MONEY
====================================== */

exports.addWalletMoney = async (req, res) => {
  let session;

  try {
    const { userId, amount, remark } = req.body;

    if (
      !mongoose.isValidObjectId(userId) ||
      !validateAmount(amount)
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid userId and amount required",
      });
    }

    const addAmount = Number(amount);

    session = await mongoose.startSession();

    let result;

    await session.withTransaction(async () => {
      const user = await User.findById(userId).session(session);

      if (!user) {
        throw new Error("USER_NOT_FOUND");
      }

      const balanceBefore = Number(user.wallet || 0);

      const updatedUser = await User.findOneAndUpdate(
        { _id: userId },
        { $inc: { wallet: addAmount } },
        { new: true, session }
      );

      if (!updatedUser) {
        throw new Error("USER_NOT_FOUND");
      }

      const [transaction] = await WalletTransaction.create(
        [
          {
            userId,
            type: "Credit",
            service: "Wallet",
            amount: addAmount,
            balanceBefore,
            balanceAfter: updatedUser.wallet,
            remark:
              typeof remark === "string" && remark.trim()
                ? remark.trim()
                : "Admin added wallet money",
            performedBy: req.user.id,
          },
        ],
        { session }
      );

      result = {
        wallet: updatedUser.wallet,
        transaction,
      };
    });

    return res.status(200).json({
      success: true,
      message: "Wallet money added successfully",
      ...result,
    });

  } catch (error) {
    console.error("Admin Add Wallet Error:", error);

    const status =
      error.message === "USER_NOT_FOUND" ? 404 : 500;

    return res.status(status).json({
      success: false,
      message:
        error.message === "USER_NOT_FOUND"
          ? "User not found"
          : "Failed to add wallet money",
    });

  } finally {
    if (session) await session.endSession();
  }
};


/* ======================================
   ADMIN DEDUCT MONEY
====================================== */

exports.deductWalletMoney = async (req, res) => {
  let session;

  try {
    const { userId, amount, remark } = req.body;

    if (
      !mongoose.isValidObjectId(userId) ||
      !validateAmount(amount)
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid userId and amount required",
      });
    }

    if (
      typeof remark !== "string" ||
      !remark.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Deduction reason is required",
      });
    }

    const deductAmount = Number(amount);

    session = await mongoose.startSession();

    let result;

    await session.withTransaction(async () => {
      const updatedUser = await User.findOneAndUpdate(
        {
          _id: userId,
          wallet: { $gte: deductAmount },
        },
        {
          $inc: { wallet: -deductAmount },
        },
        {
          new: true,
          session,
        }
      );

      if (!updatedUser) {
        const exists = await User.exists({
          _id: userId,
        }).session(session);

        if (!exists) {
          throw new Error("USER_NOT_FOUND");
        }

        throw new Error("INSUFFICIENT_BALANCE");
      }

      const balanceAfter = updatedUser.wallet;
      const balanceBefore = balanceAfter + deductAmount;

      const [transaction] = await WalletTransaction.create(
        [
          {
            userId,
            type: "Debit",
            service: "Wallet",
            amount: deductAmount,
            balanceBefore,
            balanceAfter,
            remark: remark.trim(),
            performedBy: req.user.id,
          },
        ],
        { session }
      );

      result = {
        wallet: balanceAfter,
        transaction,
      };
    });

    return res.status(200).json({
      success: true,
      message: "Wallet money deducted successfully",
      ...result,
    });

  } catch (error) {
    console.error("Admin Deduct Wallet Error:", error);

    let status = 500;
    let message = "Failed to deduct wallet money";

    if (error.message === "USER_NOT_FOUND") {
      status = 404;
      message = "User not found";
    }

    if (error.message === "INSUFFICIENT_BALANCE") {
      status = 400;
      message = "Insufficient wallet balance";
    }

    return res.status(status).json({
      success: false,
      message,
    });

  } finally {
    if (session) await session.endSession();
  }
};


/* ======================================
   USER WALLET HISTORY
====================================== */

exports.getWalletHistory = async (req, res) => {
  try {
    const requestedUserId =
      req.params.userId || req.user.id;

    if (!mongoose.isValidObjectId(requestedUserId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID",
      });
    }

    if (
      req.user.role !== "admin" &&
      String(requestedUserId) !== String(req.user.id)
    ) {
      return res.status(403).json({
        success: false,
        message: "You cannot access another user's wallet",
      });
    }

    const history = await WalletTransaction.find({
      userId: requestedUserId,
    }).sort({
      createdAt: -1,
    });

    return res.status(200).json({
      success: true,
      count: history.length,
      history,
    });

  } catch (error) {
    console.error("Wallet History Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch wallet history",
    });
  }
};


/* ======================================
   ADMIN ALL WALLET TRANSACTIONS
====================================== */

exports.getAllWalletTransactions = async (req, res) => {
  try {
    const transactions = await WalletTransaction.find()
      .populate("userId", "name email mobile")
      .populate("performedBy", "name email")
      .sort({
        createdAt: -1,
      });

    return res.status(200).json({
      success: true,
      count: transactions.length,
      transactions,
    });

  } catch (error) {
    console.error("All Wallet Transactions Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch wallet transactions",
    });
  }
};

/* USER CURRENT WALLET BALANCE */

exports.getWalletBalance = async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .select("wallet");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.json({
      success: true,
      wallet: Number(user.wallet || 0),
    });
  } catch (error) {
    console.error("Wallet Balance Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch wallet balance",
    });
  }
};
