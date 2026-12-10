
const mongoose = require("mongoose");

const User = require("../models/User");
const Withdrawal = require("../models/Withdrawal");
const WalletTransaction = require("../models/WalletTransaction");

const validateAmount = (amount) => {
  const value = Number(amount);

  return (
    Number.isFinite(value) &&
    value > 0 &&
    Math.abs(value * 100 - Math.round(value * 100)) < 0.000001
  );
};

/* ======================================
   USER: CREATE WITHDRAWAL REQUEST
====================================== */

exports.createWithdrawal = async (req, res) => {
  let session;

  try {
    const {
      accountHolderName,
      bankName,
      accountNumber,
      confirmAccountNumber,
      ifscCode,
      amount,
    } = req.body;

    const holder = String(accountHolderName || "").trim();
    const bank = String(bankName || "").trim();
    const account = String(accountNumber || "").trim();
    const confirmAccount = String(confirmAccountNumber || "").trim();
    const ifsc = String(ifscCode || "").trim().toUpperCase();
    const withdrawalAmount = Number(amount);

    if (!holder || holder.length < 3 || holder.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid account holder name",
      });
    }

    if (!bank || bank.length < 2 || bank.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid bank name",
      });
    }

    if (!/^[A-Za-z0-9]{6,24}$/.test(account)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid account number",
      });
    }

    if (account !== confirmAccount) {
      return res.status(400).json({
        success: false,
        message: "Account numbers do not match",
      });
    }

    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid IFSC code",
      });
    }

    if (!validateAmount(withdrawalAmount)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid withdrawal amount",
      });
    }

    session = await mongoose.startSession();

    let result;

    const referenceId = new mongoose.Types.ObjectId();

    await session.withTransaction(async () => {
      const user = await User.findById(req.user.id).session(session);

      if (!user || user.status !== "Active" || user.role !== "user") {
        throw new Error("USER_NOT_ACTIVE");
      }

      const balanceBefore = Number(user.wallet || 0);

      const updatedUser = await User.findOneAndUpdate(
        {
          _id: user._id,
          status: "Active",
          wallet: { $gte: withdrawalAmount },
        },
        {
          $inc: { wallet: -withdrawalAmount },
        },
        {
          new: true,
          session,
        }
      );

      if (!updatedUser) {
        throw new Error("INSUFFICIENT_BALANCE");
      }

      const [withdrawal] = await Withdrawal.create(
        [
          {
            userId: user._id,
            accountHolderName: holder,
            bankName: bank,
            accountNumber: account,
            ifscCode: ifsc,
            amount: withdrawalAmount,
            status: "Pending",
            referenceId,
          },
        ],
        { session }
      );

      await WalletTransaction.create(
        [
          {
            userId: user._id,
            type: "Debit",
            service: "Wallet",
            amount: withdrawalAmount,
            balanceBefore,
            balanceAfter: updatedUser.wallet,
            remark: "Bank withdrawal request submitted",
            referenceId,
            performedBy: user._id,
          },
        ],
        { session }
      );

      result = {
        withdrawal,
        wallet: Number(updatedUser.wallet),
      };
    });

    return res.status(201).json({
      success: true,
      message: "Withdrawal request submitted successfully",
      ...result,
    });
  } catch (error) {
    console.error("Create Withdrawal Error:", error);

    if (error.message === "USER_NOT_ACTIVE") {
      return res.status(403).json({
        success: false,
        message: "Your account is not active",
      });
    }

    if (error.message === "INSUFFICIENT_BALANCE") {
      return res.status(400).json({
        success: false,
        message: "Insufficient wallet balance",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to submit withdrawal request",
    });
  } finally {
    if (session) await session.endSession();
  }
};


/* ======================================
   USER: MY WITHDRAWAL HISTORY
====================================== */

exports.getMyWithdrawals = async (req, res) => {
  try {
    const withdrawals = await Withdrawal.find({
      userId: req.user.id,
    })
      .select("-accountNumber")
      .sort({ createdAt: -1 });

    return res.json({
      success: true,
      count: withdrawals.length,
      withdrawals,
    });
  } catch (error) {
    console.error("My Withdrawals Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch withdrawal history",
    });
  }
};


/* ======================================
   ADMIN: ALL WITHDRAWAL REQUESTS
====================================== */

exports.getAllWithdrawals = async (req, res) => {
  try {
    const withdrawals = await Withdrawal.find()
      .select("+accountNumber")
      .populate("userId", "name mobile")
      .populate("processedBy", "name")
      .sort({ createdAt: -1 });

    return res.json({
      success: true,
      count: withdrawals.length,
      withdrawals,
    });
  } catch (error) {
    console.error("All Withdrawals Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch withdrawal requests",
    });
  }
};


/* ======================================
   ADMIN: UPDATE WITHDRAWAL STATUS
====================================== */

exports.updateWithdrawalStatus = async (req, res) => {
  let session;

  try {
    const { status, utrNumber, adminRemark } = req.body;
    const withdrawalId = req.params.id;

    if (!mongoose.isValidObjectId(withdrawalId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid withdrawal ID",
      });
    }

    const newStatus = String(status || "").trim();
    const utr = String(utrNumber || "").trim();
    const remark = String(adminRemark || "").trim();

    if (!["Processing", "Paid", "Rejected"].includes(newStatus)) {
      return res.status(400).json({
        success: false,
        message: "Invalid withdrawal status",
      });
    }

    if (newStatus === "Paid" && !utr) {
      return res.status(400).json({
        success: false,
        message: "UTR number is required to mark as Paid",
      });
    }

    session = await mongoose.startSession();

    let updatedWithdrawal;

    await session.withTransaction(async () => {
      const withdrawal = await Withdrawal.findById(withdrawalId)
        .select("+accountNumber")
        .session(session);

      if (!withdrawal) {
        throw new Error("WITHDRAWAL_NOT_FOUND");
      }

      if (!["Pending", "Processing"].includes(withdrawal.status)) {
        throw new Error("WITHDRAWAL_ALREADY_FINAL");
      }

      const previousStatus = withdrawal.status;

      if (newStatus === "Rejected") {
        const user = await User.findById(withdrawal.userId).session(session);

        if (!user) {
          throw new Error("USER_NOT_FOUND");
        }

        const balanceBefore = Number(user.wallet || 0);

        const updatedUser = await User.findByIdAndUpdate(
          user._id,
          {
            $inc: { wallet: withdrawal.amount },
          },
          {
            new: true,
            session,
          }
        );

        await WalletTransaction.create(
          [
            {
              userId: user._id,
              type: "Refund",
              service: "Wallet",
              amount: withdrawal.amount,
              balanceBefore,
              balanceAfter: updatedUser.wallet,
              remark: "Bank withdrawal rejected - wallet refund",
              referenceId: withdrawal.referenceId,
              performedBy: req.user.id,
            },
          ],
          { session }
        );
      }

      const updateData = {
        status: newStatus,
        adminRemark: remark,
        processedBy: req.user.id,
        processedAt: new Date(),
      };

      if (newStatus === "Paid") {
        updateData.utrNumber = utr;
      }

      const updated = await Withdrawal.findOneAndUpdate(
        {
          _id: withdrawalId,
          status: previousStatus,
        },
        {
          $set: updateData,
        },
        {
          new: true,
          session,
        }
      )
        .select("+accountNumber");

      if (!updated) {
        throw new Error("WITHDRAWAL_ALREADY_FINAL");
      }

      updatedWithdrawal = updated;
    });

    return res.json({
      success: true,
      message: `Withdrawal marked as ${newStatus}`,
      withdrawal: updatedWithdrawal,
    });
  } catch (error) {
    console.error("Update Withdrawal Status Error:", error);

    if (error.message === "WITHDRAWAL_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "Withdrawal request not found",
      });
    }

    if (error.message === "WITHDRAWAL_ALREADY_FINAL") {
      return res.status(400).json({
        success: false,
        message: "This withdrawal request has already been completed",
      });
    }

    if (error.message === "USER_NOT_FOUND") {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to update withdrawal status",
    });
  } finally {
    if (session) await session.endSession();
  }
};
