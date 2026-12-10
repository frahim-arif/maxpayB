
const mongoose = require("mongoose");

const CommissionSchema = new mongoose.Schema(
  {
    service: {
      type: String,
      enum: ["Recharge", "BBPS", "DMT", "Wallet"],
      required: true,
      default: "Recharge",
    },

    // All means common rule for all operators
    operator: {
      type: String,
      enum: ["All", "Jio", "Airtel", "Vi", "BSNL"],
      default: "All",
      required: true,
    },

    commissionType: {
      type: String,
      enum: ["Flat", "Percent"],
      default: "Percent",
      required: true,
    },

    // Total commission expected from API provider
    providerCommission: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Credited to retailer's wallet
    retailerCommission: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Recorded as MaxPay owner earning
    ownerCommission: {
      type: Number,
      default: 0,
      min: 0,
    },

    status: {
      type: String,
      enum: ["Active", "Inactive"],
      default: "Active",
    },
  },
  { timestamps: true }
);

CommissionSchema.index({
  service: 1,
  operator: 1,
  status: 1,
});

module.exports =
  mongoose.models.Commission ||
  mongoose.model("Commission", CommissionSchema);
