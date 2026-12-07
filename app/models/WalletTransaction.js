
const mongoose = require("mongoose");

const WalletTransactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    type: {
      type: String,
      enum: ["Credit", "Debit", "Refund", "Commission"],
      required: true,
    },

    service: {
      type: String,
      enum: [
        "Wallet",
        "Recharge",
        "BBPS",
        "DMT",
        "Commission",
      ],
      required: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },

    balanceBefore: {
      type: Number,
      required: true,
    },

    balanceAfter: {
      type: Number,
      required: true,
    },

    remark: {
      type: String,
      default: "",
    },

    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },

    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    idempotencyKey: {
      type: String,
      default: undefined,
    },
  },
  {
    timestamps: true,
  }
);

WalletTransactionSchema.index(
  { idempotencyKey: 1 },
  {
    unique: true,
    sparse: true,
  }
);

module.exports =
  mongoose.models.WalletTransaction ||
  mongoose.model("WalletTransaction", WalletTransactionSchema);
