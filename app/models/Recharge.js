const mongoose = require("mongoose");

const RechargeSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    mobile: {
      type: String,
      required: true,
      trim: true,
    },

    operator: {
      type: String,
      required: true,
      enum: ["Jio", "Airtel", "Vi", "BSNL"],
    },

    amount: {
      type: Number,
      required: true,
    },

    status: {
      type: String,
      enum: ["Pending", "Success", "Failed"],
      default: "Pending",
    },

    transactionId: {
      type: String,
      default: "",
    },

    apiResponse: {
      type: Object,
      default: {},
    },

    profit: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

module.exports =
  mongoose.models.Recharge ||
  mongoose.model("Recharge", RechargeSchema);