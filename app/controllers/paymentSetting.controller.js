
const PaymentSetting = require("../models/PaymentSetting");
const fs = require("fs");
const path = require("path");

/* ======================================
   GET ADMIN PAYMENT SETTINGS
====================================== */

exports.getAdminPaymentSetting = async (req, res) => {
  try {
    let setting = await PaymentSetting.findOne();

    if (!setting) {
      setting = await PaymentSetting.create({
        upiId: "",
        payeeName: "",
        qrImage: "",
        isActive: true,
      });
    }

    return res.status(200).json({
      success: true,
      setting,
    });
  } catch (error) {
    console.error("Get Payment Setting Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch payment settings",
    });
  }
};

/* ======================================
   UPDATE ADMIN PAYMENT SETTINGS
====================================== */

exports.updateAdminPaymentSetting = async (req, res) => {
  try {
    const { upiId, payeeName, isActive } = req.body;

    let setting = await PaymentSetting.findOne();

    if (!setting) {
      setting = new PaymentSetting();
    }

    if (upiId !== undefined) {
      setting.upiId = String(upiId).trim();
    }

    if (payeeName !== undefined) {
      setting.payeeName = String(payeeName).trim();
    }

    if (isActive !== undefined) {
      if (isActive !== true && isActive !== false) {
        return res.status(400).json({
          success: false,
          message: "isActive must be true or false",
        });
      }

      setting.isActive = isActive;
    }

    if (req.user?.id) {
  setting.updatedBy = req.user.id;
}

    await setting.save();

    return res.status(200).json({
      success: true,
      message: "Payment settings updated successfully",
      setting,
    });
  } catch (error) {
    console.error("Update Payment Setting Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update payment settings",
    });
  }
};

/* ======================================
   UPLOAD / REPLACE QR IMAGE
====================================== */

exports.uploadPaymentQR = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select a QR image",
      });
    }

    let setting = await PaymentSetting.findOne();

    if (!setting) {
      setting = new PaymentSetting();
    }

    const oldImage = setting.qrImage;

    setting.qrImage = `/uploads/payment-qr/${req.file.filename}`;
    if (req.user?.id) {
  setting.updatedBy = req.user.id;
}

    await setting.save();

    // Delete previous locally stored QR after successful save.
    if (
      oldImage &&
      oldImage.startsWith("/uploads/payment-qr/")
    ) {
      const oldPath = path.join(
        __dirname,
        "../../",
        oldImage.replace(/^\/+/, "")
      );

      if (oldPath !== req.file.path) {
        fs.promises.unlink(oldPath).catch((error) => {
          if (error.code !== "ENOENT") {
            console.error("Old QR cleanup error:", error);
          }
        });
      }
    }

    return res.status(200).json({
      success: true,
      message: "QR image uploaded successfully",
      setting,
    });
  } catch (error) {
    console.error("Upload Payment QR Error:", error);

    // Remove newly uploaded file if saving failed.
    if (req.file?.path) {
      fs.promises.unlink(req.file.path).catch(() => {});
    }

    return res.status(500).json({
      success: false,
      message: "QR image upload failed",
    });
  }
};

/* ======================================
   GET PUBLIC PAYMENT SETTINGS
====================================== */

exports.getPublicPaymentSetting = async (req, res) => {
  try {
    const setting = await PaymentSetting.findOne({
      isActive: true,
    }).select("upiId payeeName qrImage isActive");

    if (!setting) {
      return res.status(404).json({
        success: false,
        message: "Online wallet payment is currently unavailable",
      });
    }

    return res.status(200).json({
      success: true,
      setting,
    });
  } catch (error) {
    console.error("Public Payment Setting Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch payment details",
    });
  }
};
