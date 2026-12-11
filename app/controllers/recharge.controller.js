
const axios = require("axios");
const mongoose = require("mongoose");
const { generateEkoHeaders } = require("../utils/ekoAuth");

const Recharge = require("../models/Recharge");
const User = require("../models/User");
const WalletTransaction = require("../models/WalletTransaction");
const Commission = require("../models/Commission");
const OwnerEarning = require("../models/OwnerEarning");

const roundMoney = (value) =>
  Math.round((Number(value) + Number.EPSILON) * 100) / 100;

/* GET OPERATOR */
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

    return res.json({
      success: true,
      data: response.data,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.response?.data || error.message,
    });
  }
};

/* CREATE DEMO RECHARGE WITH COMMISSION */
exports.createRecharge = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const { userId, mobile, operator, amount } = req.body;
    const rechargeAmount = Number(amount);

    if (
      !userId ||
      !mongoose.isValidObjectId(userId) ||
      !mobile ||
      !operator ||
      !Number.isFinite(rechargeAmount) ||
      rechargeAmount <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid user, mobile, operator and amount are required",
      });
    }

    const validOperators = ["Jio", "Airtel", "Vi", "BSNL"];

    if (!validOperators.includes(operator)) {
      return res.status(400).json({
        success: false,
        message: "Invalid recharge operator",
      });
    }

    let result;

    await session.withTransaction(async () => {
      // Check wallet and debit atomically
      const updatedUser = await User.findOneAndUpdate(
        {
          _id: userId,
          wallet: { $gte: rechargeAmount },
        },
        {
          $inc: { wallet: -rechargeAmount },
        },
        {
          new: true,
          session,
        }
      );

      if (!updatedUser) {
        const exists = await User.exists({ _id: userId }).session(session);

        if (!exists) {
          throw new Error("User not found");
        }

        throw new Error("Insufficient wallet balance");
      }

      const balanceAfterDebit = roundMoney(updatedUser.wallet);
      const balanceBeforeDebit = roundMoney(
        balanceAfterDebit + rechargeAmount
      );

      // Demo recharge record
      const transactionId =
        "TXN" + Date.now() + Math.floor(Math.random() * 1000);

      const recharge = await Recharge.create(
        [
          {
            userId,
            mobile,
            operator,
            amount: rechargeAmount,
            status: "Success",
            transactionId,
            profit: 0,
            apiResponse: {
              provider: "Demo Mode",
              responseCode: 200,
              message: "Recharge API not connected yet",
            },
          },
        ],
        { session }
      );

      const rechargeRecord = recharge[0];

      // Recharge debit ledger
      await WalletTransaction.create(
        [
          {
            userId,
            type: "Debit",
            service: "Recharge",
            amount: rechargeAmount,
            balanceBefore: balanceBeforeDebit,
            balanceAfter: balanceAfterDebit,
            remark: `Mobile recharge ${mobile} - ${operator}`,
            referenceId: rechargeRecord._id,
            idempotencyKey: `recharge-debit:${rechargeRecord._id}`,
          },
        ],
        { session }
      );

      // Find operator-specific rule first.
      // If no operator-specific rule exists, use All.
      let commissionRule = await Commission.findOne({
        service: "Recharge",
        operator,
      }).session(session);

      if (!commissionRule) {
        commissionRule = await Commission.findOne({
          service: "Recharge",
          operator: "All",
        }).session(session);
      }

      let providerAmount = 0;
      let retailerAmount = 0;
      let ownerAmount = 0;

      if (commissionRule && commissionRule.status === "Active") {
        const calculate = (rate) => {
          const value = Number(rate || 0);

          if (commissionRule.commissionType === "Percent") {
            return roundMoney((rechargeAmount * value) / 100);
          }

          return roundMoney(value);
        };

        providerAmount = calculate(
          commissionRule.providerCommission
        );

        retailerAmount = calculate(
          commissionRule.retailerCommission
        );

        ownerAmount = calculate(
          commissionRule.ownerCommission
        );


        console.log("COMMISSION DEBUG:", {
  operator,
  commissionType: commissionRule.commissionType,
  providerRate: commissionRule.providerCommission,
  retailerRate: commissionRule.retailerCommission,
  ownerRate: commissionRule.ownerCommission,
  providerAmount,
  retailerAmount,
  ownerAmount,
  total: Number((retailerAmount + ownerAmount).toFixed(2)),
});
        // Safety validation
       if (
  roundMoney(retailerAmount + ownerAmount) > roundMoney(providerAmount) ||
  providerAmount < 0 ||
  retailerAmount < 0 ||
  ownerAmount < 0
) {
          throw new Error("Invalid commission configuration");
        }

        // Retailer wallet credit
        if (retailerAmount > 0) {
          const retailerBefore = roundMoney(updatedUser.wallet);

          const retailerAfterUpdate = await User.findByIdAndUpdate(
            userId,
            {
              $inc: { wallet: retailerAmount },
            },
            {
              new: true,
              session,
            }
          );

          if (!retailerAfterUpdate) {
            throw new Error("Retailer wallet credit failed");
          }

          const retailerAfter = roundMoney(
            retailerAfterUpdate.wallet
          );

          await WalletTransaction.create(
            [
              {
                userId,
                type: "Commission",
                service: "Recharge",
                amount: retailerAmount,
                balanceBefore: retailerBefore,
                balanceAfter: retailerAfter,
                remark: `Recharge retailer commission - ${mobile}`,
                referenceId: rechargeRecord._id,
                idempotencyKey:
                  `recharge-retailer-commission:${rechargeRecord._id}`,
              },
            ],
            { session }
          );

          updatedUser.wallet = retailerAfter;
        }

        // Owner earning record.
        // Pending means recorded but not yet paid to an owner wallet.
        if (ownerAmount > 0) {
          await OwnerEarning.create(
            [
              {
                service: "Recharge",
                operator,
                rechargeId: rechargeRecord._id,
                userId,
                amount: ownerAmount,
                commissionType: commissionRule.commissionType,
                commissionRate: Number(
                  commissionRule.ownerCommission || 0
                ),
                status: "Pending",
                remark: `Owner earning from recharge ${transactionId}`,
              },
            ],
            { session }
          );
        }

        // Save provider commission pool in existing profit field
        rechargeRecord.profit = providerAmount;
        await rechargeRecord.save({ session });
      }

      result = {
        recharge: rechargeRecord,
        walletBalance: roundMoney(updatedUser.wallet),
        commission: {
          provider: providerAmount,
          retailer: retailerAmount,
          owner: ownerAmount,
          ruleApplied: Boolean(
            commissionRule && commissionRule.status === "Active"
          ),
        },
      };
    });

    return res.status(201).json({
      success: true,
      message: "Demo Recharge Successful",
      walletBalance: result.walletBalance,
      recharge: result.recharge,
      commission: result.commission,
    });
  } catch (error) {
    console.error("Create Recharge Error:", error);

    const message = error.message || "Recharge failed";

    const status =
      message === "User not found" ? 404 :
      message === "Insufficient wallet balance" ? 400 :
      500;

    return res.status(status).json({
      success: false,
      message,
    });
  } finally {
    await session.endSession();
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

/* LOGGED-IN USER: MY COMMISSION */
exports.getMyCommission = async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId || !mongoose.isValidObjectId(userId)) {
      return res.status(401).json({
        success: false,
        message: "Invalid user authentication",
      });
    }

    // Start of today (server local time)
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const summary = await WalletTransaction.aggregate([
      {
        $match: {
          userId: new mongoose.Types.ObjectId(userId),
          type: "Commission",
        },
      },
      {
        $group: {
          _id: null,
          totalCommission: { $sum: "$amount" },
          todayCommission: {
            $sum: {
              $cond: [
                { $gte: ["$createdAt", today] },
                "$amount",
                0,
              ],
            },
          },
          totalTransactions: { $sum: 1 },
        },
      },
    ]);

    const history = await WalletTransaction.find({
      userId,
      type: "Commission",
    })
      .select("service amount remark referenceId createdAt")
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    const data = summary[0] || {
      totalCommission: 0,
      todayCommission: 0,
      totalTransactions: 0,
    };

    return res.status(200).json({
      success: true,
      summary: {
        totalCommission: roundMoney(data.totalCommission),
        todayCommission: roundMoney(data.todayCommission),
        totalTransactions: data.totalTransactions,
      },
      history,
    });
  } catch (error) {
    console.error("My Commission Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch commission history",
    });
  }
};

