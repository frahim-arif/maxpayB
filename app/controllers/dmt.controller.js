const DmtTransaction = require("../models/dmt.model");
const User = require("../models/User");
const WalletTransaction = require("../models/WalletTransaction");

exports.transferMoney = async (req, res) => {
  try {
    const {
      userId,
      senderMobile,
      beneficiaryName,
      accountNumber,
      ifsc,
      amount,
    } = req.body;

    const transferAmount = Number(amount);

    if (
      !userId ||
      !senderMobile ||
      !beneficiaryName ||
      !accountNumber ||
      !ifsc ||
      !transferAmount ||
      transferAmount <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid fields are required",
      });
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (user.wallet < transferAmount) {
      return res.status(400).json({
        success: false,
        message: "Insufficient wallet balance",
      });
    }

    const balanceBefore = user.wallet;

    user.wallet -= transferAmount;
    await user.save();

    const balanceAfter = user.wallet;

    const transactionId = "DMT" + Date.now();

    const transaction = await DmtTransaction.create({
      userId,
      senderMobile,
      beneficiaryName,
      accountNumber,
      ifsc,
      amount: transferAmount,
      transactionId,
      status: "Success",
    });

    await WalletTransaction.create({
      userId,
      type: "Debit",
      service: "DMT",
      amount: transferAmount,
      balanceBefore,
      balanceAfter,
      remark: `DMT transfer to ${beneficiaryName} - ${accountNumber}`,
      referenceId: transaction._id,
    });

    res.json({
      success: true,
      message: "Money transferred successfully",
      transaction,
      wallet: user.wallet,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Transfer failed",
      error: error.message,
    });
  }
};

exports.getHistory = async (req, res) => {
  try {
    const history = await DmtTransaction.find({
      userId: req.params.userId,
    }).sort({ createdAt: -1 });

    res.json({
      success: true,
      history,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch history",
      error: error.message,
    });
  }
};