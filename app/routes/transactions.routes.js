const express = require("express");
const router = express.Router();

const Recharge = require("../models/Recharge");
const DmtTransaction = require("../models/dmt.model");
const BbpsTransaction = require("../models/bbps.model");

router.get("/all/:userId", async (req, res) => {
  try {
    const { userId } = req.params;

    const recharges = await Recharge.find({ userId });
    const dmt = await DmtTransaction.find({ userId });
    const bbps = await BbpsTransaction.find({ userId });

    const allTransactions = [
      ...recharges.map((item) => ({
        _id: item._id,
        type: "Recharge",
        details: item.operator || item.mobile,
        mobile: item.mobile,
        amount: item.amount,
        transactionId: item.transactionId,
        status: item.status,
        createdAt: item.createdAt,
      })),

      ...dmt.map((item) => ({
        _id: item._id,
        type: "DMT",
        details: item.beneficiaryName,
        mobile: item.senderMobile,
        amount: item.amount,
        transactionId: item.transactionId,
        status: item.status,
        createdAt: item.createdAt,
      })),

      ...bbps.map((item) => ({
        _id: item._id,
        type: "BBPS",
        details: item.billerName,
        mobile: item.consumerNumber,
        amount: item.amount,
        transactionId: item.transactionId,
        status: item.status,
        createdAt: item.createdAt,
      })),
    ].sort(
      (a, b) =>
        new Date(b.createdAt) - new Date(a.createdAt)
    );

    res.json({
      success: true,
      transactions: allTransactions,
      stats: {
        totalTransactions: allTransactions.length,
        totalRechargeAmount: recharges.reduce(
          (t, i) => t + Number(i.amount || 0),
          0
        ),
        totalDmtAmount: dmt.reduce(
          (t, i) => t + Number(i.amount || 0),
          0
        ),
        totalBbpsAmount: bbps.reduce(
          (t, i) => t + Number(i.amount || 0),
          0
        ),
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch transactions",
      error: error.message,
    });
  }
});

module.exports = router;