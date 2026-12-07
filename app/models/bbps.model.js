const mongoose = require("mongoose");

const bbpsSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    billerType: {
      type: String,
      required: true,
      trim: true,
    },

    billerName: {
      type: String,
      required: true,
      trim: true,
    },

    consumerNumber: {
      type: String,
      required: true,
      trim: true,
    },

    customerName: {
      type: String,
      default: "",
      trim: true,
    },

    amount: {
      type: Number,
      required: true,
    },

    dueDate: {
      type: String,
      default: "",
    },

    transactionId: {
      type: String,
      required: true,
      unique: true,
    },

    status: {
      type: String,
      enum: ["Success", "Pending", "Failed"],
      default: "Pending",
    },

    // ✅ Retailer Commission
    retailerCommission: {
      type: Number,
      default: 0,
    },

    // ✅ Admin/Owner Commission
    ownerCommission: {
      type: Number,
      default: 0,
    },

    // ✅ API Response
    apiResponse: {
      type: Object,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

module.exports =
  mongoose.models.BbpsTransaction ||
  mongoose.model("BbpsTransaction", bbpsSchema);