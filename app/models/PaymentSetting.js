
const mongoose = require("mongoose");

const PaymentSettingSchema = new mongoose.Schema(
  {
    upiId: {
      type: String,
      default: "",
      trim: true,
    },

    payeeName: {
      type: String,
      default: "",
      trim: true,
    },

    qrImage: {
      type: String,
      default: "",
    },

    // Cloudinary image ID
    qrImagePublicId: {
      type: String,
      default: "",
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.PaymentSetting ||
  mongoose.model("PaymentSetting", PaymentSettingSchema);
