const mongoose = require("mongoose");

const WalletOrderSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 1,
    },

    // Commission snapshot saved when request is created
    commissionAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    commissionType: {
      type: String,
      enum: ["Flat", "Percent"],
      default: "Percent",
    },

    commissionRate: {
      type: Number,
      default: 0,
      min: 0,
    },

    totalCredit: {
      type: Number,
      default: 0,
      min: 0,
    },

    merchantOrderId: {
      type: String,
      required: true,
      unique: true,
    },

    paymentMethod: {
      type: String,
      enum: ["PhonePe", "ManualQR"],
      default: "PhonePe",
    },

    phonepeOrderId: {
      type: String,
      default: "",
    },

    paymentReference: {
      type: String,
      default: "",
    },

    paymentScreenshot: {
      type: String,
      default: "",
    },

    status: {
      type: String,
      enum: ["Pending", "Success", "Failed", "Rejected"],
      default: "Pending",
      index: true,
    },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    reviewRemark: {
      type: String,
      default: "",
    },

    creditedAt: {
      type: Date,
      default: null,
    },

    response: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

module.exports =
  mongoose.models.WalletOrder ||
  mongoose.model("WalletOrder", WalletOrderSchema);