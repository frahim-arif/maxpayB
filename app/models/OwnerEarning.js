
const mongoose = require("mongoose");

const OwnerEarningSchema = new mongoose.Schema(
  {
    service: {
      type: String,
      enum: ["Recharge", "BBPS", "DMT"],
      required: true,
    },

    operator: {
      type: String,
      default: "All",
    },

    rechargeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Recharge",
      required: true,
      unique: true,
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    commissionType: {
      type: String,
      enum: ["Flat", "Percent"],
      required: true,
    },

    commissionRate: {
      type: Number,
      required: true,
      min: 0,
    },

    status: {
      type: String,
      enum: ["Pending", "Credited", "Reversed"],
      default: "Pending",
    },

    remark: {
      type: String,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

module.exports =
  mongoose.models.OwnerEarning ||
  mongoose.model("OwnerEarning", OwnerEarningSchema);
