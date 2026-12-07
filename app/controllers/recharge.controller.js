const axios = require("axios");
const { generateEkoHeaders } = require("../utils/ekoAuth");

const Recharge = require("../models/Recharge");
const User = require("../models/User");
const WalletTransaction = require("../models/WalletTransaction");

exports.getOperator = async (req, res) => {
  try {
    const { mobile } = req.params;

    const url = `${process.env.EKO_BASE_URL}/v3/customer/payment/bbps/recharge/${mobile}/operator`;

    const response = await axios.get(url, {
      headers: {
        ...generateEkoHeaders(),
        initiator_id: process.env.EKO_INITIATOR_ID,
      },
      params: {
        initiator_id: process.env.EKO_INITIATOR_ID,
        user_code: process.env.EKO_USER_CODE,
      },
    });

    res.json({
      success: true,
      data: response.data,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.response?.data || error.message,
    });
  }
};

/* CREATE RECHARGE */
exports.createRecharge = async (req, res) => {
  try {
    const { userId, mobile, operator, amount } = req.body;

    const rechargeAmount = Number(amount);

    if (!userId || !mobile || !operator || !rechargeAmount || rechargeAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: "All fields are required",
      });
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (user.wallet < rechargeAmount) {
      return res.status(400).json({
        success: false,
        message: "Insufficient wallet balance",
      });
    }

    const balanceBefore = user.wallet;

    user.wallet -= rechargeAmount;
    await user.save();

    const balanceAfter = user.wallet;

    const transactionId = "TXN" + Date.now();
    const profit = rechargeAmount * 0.03;

    const recharge = await Recharge.create({
      userId,
      mobile,
      operator,
      amount: rechargeAmount,
      status: "Success",
      transactionId,
      profit,
      apiResponse: {
        provider: "Demo Mode",
        responseCode: 200,
        message: "Recharge API not connected yet",
      },
    });

    await WalletTransaction.create({
      userId,
      type: "Debit",
      service: "Recharge",
      amount: rechargeAmount,
      balanceBefore,
      balanceAfter,
      remark: `Mobile recharge ${mobile} - ${operator}`,
      referenceId: recharge._id,
    });

    return res.status(201).json({
      success: true,
      message: "Recharge Successful",
      walletBalance: user.wallet,
      recharge,
    });
  } catch (error) {
    console.log(error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/* RECHARGE HISTORY */
exports.getRechargeHistory = async (req, res) => {
  try {
    const { userId } = req.params;

    const history = await Recharge.find({ userId }).sort({
      createdAt: -1,
    });

    return res.status(200).json({
      success: true,
      history,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/* ADMIN ALL RECHARGES */
exports.getAllRecharges = async (req, res) => {
  try {
    const recharges = await Recharge.find()
      .populate("userId", "name email")
      .sort({
        createdAt: -1,
      });

    return res.status(200).json({
      success: true,
      recharges,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};