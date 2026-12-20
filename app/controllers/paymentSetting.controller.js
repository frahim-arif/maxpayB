
const PaymentSetting = require("../models/PaymentSetting");
const cloudinary = require("../config/cloudinary");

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
        qrImagePublicId: "",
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
      const activeValue =
        isActive === true || isActive === "true";

      const inactiveValue =
        isActive === false || isActive === "false";

      if (!activeValue && !inactiveValue) {
        return res.status(400).json({
          success: false,
          message: "isActive must be true or false",
        });
      }

      setting.isActive = activeValue;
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
  let uploadedPublicId = "";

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

    const oldPublicId = setting.qrImagePublicId || "";

    // Upload image directly to Cloudinary
    const uploadResult = await new Promise(
      (resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: "maxpay/payment-qr",
            resource_type: "image",
          },
          (error, result) => {
            if (error) {
              return reject(error);
            }

            resolve(result);
          }
        );

        stream.end(req.file.buffer);
      }
    );

    uploadedPublicId = uploadResult.public_id;

    // Save permanent Cloudinary URL in MongoDB
    setting.qrImage = uploadResult.secure_url;
    setting.qrImagePublicId = uploadResult.public_id;

    if (req.user?.id) {
      setting.updatedBy = req.user.id;
    }

    await setting.save();

    // Delete old Cloudinary image after successful DB save
    if (
      oldPublicId &&
      oldPublicId !== uploadedPublicId
    ) {
      try {
        await cloudinary.uploader.destroy(oldPublicId, {
          resource_type: "image",
        });
      } catch (deleteError) {
        console.error(
          "Old QR deletion error:",
          deleteError.message
        );
      }
    }

    return res.status(200).json({
      success: true,
      message: "QR image uploaded successfully",
      setting,
    });

  } catch (error) {
    console.error("Upload Payment QR Error:", error);

    // Clean up newly uploaded image if DB save failed
    if (uploadedPublicId) {
      try {
        await cloudinary.uploader.destroy(uploadedPublicId, {
          resource_type: "image",
        });
      } catch (cleanupError) {
        console.error("QR cleanup error:", cleanupError.message);
      }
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
