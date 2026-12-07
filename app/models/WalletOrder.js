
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
