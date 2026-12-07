
const mongoose = require("mongoose");

const EmailOTPSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    hash: {
      type: String,
      required: true,
    },
    purpose: {
      type: String,
      enum: ["login", "register"],
      required: true,
    },
    createdAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    attempts: {
      type: Number,
      default: 0,
    },
  },
  { versionKey: false }
);

// Expired OTP records are automatically cleaned up by MongoDB.
EmailOTPSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports =
  mongoose.models.EmailOTP ||
  mongoose.model("EmailOTP", EmailOTPSchema);
