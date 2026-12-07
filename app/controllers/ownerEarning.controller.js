
const OwnerEarning = require("../models/OwnerEarning");

// GET OWNER EARNINGS SUMMARY
exports.getOwnerEarningSummary = async (req, res) => {
  try {
    const summary = await OwnerEarning.aggregate([
      {
        $group: {
          _id: "$status",
          totalAmount: { $sum: "$amount" },
          totalTransactions: { $sum: 1 },
        },
      },
    ]);

    const result = {
      totalEarning: 0,
      pendingEarning: 0,
      reversedEarning: 0,
      totalTransactions: 0,
    };

    summary.forEach((item) => {
      if (item._id === "Credited") {
        result.totalEarning = item.totalAmount;
      }

      if (item._id === "Pending") {
        result.pendingEarning = item.totalAmount;
      }

      if (item._id === "Reversed") {
        result.reversedEarning = item.totalAmount;
      }

      result.totalTransactions += item.totalTransactions;
    });

    return res.status(200).json({
      success: true,
      summary: result,
    });
  } catch (error) {
    console.error("Owner Earning Summary Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};


// GET OWNER EARNING HISTORY
exports.getOwnerEarningHistory = async (req, res) => {
  try {
    const earnings = await OwnerEarning.find()
      .populate("userId", "name mobile")
      .populate("rechargeId", "mobile operator amount transactionId status")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      total: earnings.length,
      earnings,
    });
  } catch (error) {
    console.error("Owner Earning History Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
