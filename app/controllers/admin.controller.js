
const User = require("../models/User");
const bcrypt = require("bcryptjs");

const Recharge = require("../models/Recharge");
const WalletTransaction = require("../models/WalletTransaction");

/* ======================================
   DASHBOARD STATS
====================================== */

exports.getStats = async (req, res) => {
  try {
    const totalUsers = await User.countDocuments({
      role: "user",
    });

    const totalTransactions =
      await WalletTransaction.countDocuments();

    const rechargeAgg = await Recharge.aggregate([
      {
        $match: {
          status: "Success",
        },
      },
      {
        $group: {
          _id: null,
          totalRechargeAmount: {
            $sum: "$amount",
          },
          totalRechargeProfit: {
            $sum: "$profit",
          },
        },
      },
    ]);

    const walletAgg = await User.aggregate([
      {
        $group: {
          _id: null,
          totalWalletBalance: {
            $sum: "$wallet",
          },
        },
      },
    ]);

    const totalRechargeAmount =
      rechargeAgg[0]?.totalRechargeAmount || 0;

    const totalRechargeProfit =
      rechargeAgg[0]?.totalRechargeProfit || 0;

    const totalWalletBalance =
      walletAgg[0]?.totalWalletBalance || 0;

    return res.status(200).json({
      success: true,
      stats: {
        totalUsers,
        totalTransactions,
        totalRechargeAmount,
        totalRechargeProfit,
        totalWalletBalance,
        totalDmtAmount: 0,
        totalBbpsAmount: 0,
        totalRevenue: totalRechargeProfit,
      },
    });
  } catch (error) {
    console.error("Admin Stats Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch dashboard statistics",
    });
  }
};

/* ======================================
   RECENT RECHARGES
====================================== */

exports.getRecentRecharges = async (req, res) => {
  try {
    const recharges = await Recharge.find()
      .populate("userId", "name email mobile")
      .sort({ createdAt: -1 })
      .limit(10);

    return res.status(200).json({
      success: true,
      recharges,
    });
  } catch (error) {
    console.error("Recent Recharges Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch recent recharges",
    });
  }
};

/* ======================================
   RESET OWN ADMIN PASSWORD
====================================== */

exports.resetAdminPassword = async (req, res) => {
  try {
    const adminId = req.user?.id;
    const { currentPassword, newPassword } = req.body;

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    if (
      typeof currentPassword !== "string" ||
      !currentPassword ||
      typeof newPassword !== "string" ||
      !newPassword
    ) {
      return res.status(400).json({
        success: false,
        message: "Current password and new password are required",
      });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({
        success: false,
        message: "New password must be at least 8 characters",
      });
    }

    const admin = await User.findOne({
      _id: adminId,
      role: "admin",
    });

    if (!admin) {
      return res.status(404).json({
        success: false,
        message: "Admin account not found",
      });
    }

    if (admin.status !== "Active") {
      return res.status(403).json({
        success: false,
        message: "Admin account is not active",
      });
    }

    if (!admin.password) {
      return res.status(400).json({
        success: false,
        message: "Admin password is not configured",
      });
    }

    const isMatch = await bcrypt.compare(
      currentPassword,
      admin.password
    );

    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: "Current password is incorrect",
      });
    }

    const isSamePassword = await bcrypt.compare(
      newPassword,
      admin.password
    );

    if (isSamePassword) {
      return res.status(400).json({
        success: false,
        message: "New password must be different from current password",
      });
    }

    admin.password = await bcrypt.hash(newPassword, 12);

    await admin.save();

    return res.status(200).json({
      success: true,
      message: "Admin password updated successfully",
    });
  } catch (error) {
    console.error("Admin Password Update Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update admin password",
    });
  }
};

/* ======================================
   UPDATE OWN ADMIN PROFILE
====================================== */

exports.updateAdminProfile = async (req, res) => {
  try {
    const adminId = req.user?.id;
    const { name, email } = req.body;

    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof email !== "string" ||
      !email.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Name and email are required",
      });
    }

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Name cannot exceed 100 characters",
      });
    }

    if (cleanEmail.length > 254) {
      return res.status(400).json({
        success: false,
        message: "Email address is too long",
      });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address",
      });
    }

    const admin = await User.findOne({
      _id: adminId,
      role: "admin",
    });

    if (!admin) {
      return res.status(404).json({
        success: false,
        message: "Admin account not found",
      });
    }

    if (admin.status !== "Active") {
      return res.status(403).json({
        success: false,
        message: "Admin account is not active",
      });
    }

    const existingEmail = await User.findOne({
      email: cleanEmail,
      _id: { $ne: adminId },
    });

    if (existingEmail) {
      return res.status(409).json({
        success: false,
        message: "This email is already registered",
      });
    }

    admin.name = cleanName;
    admin.email = cleanEmail;

    await admin.save();

    return res.status(200).json({
      success: true,
      message: "Admin profile updated successfully",
      admin: {
        id: admin._id,
        name: admin.name,
        email: admin.email,
        role: admin.role,
        status: admin.status,
      },
    });
  } catch (error) {
    console.error("Admin Profile Update Error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This email is already registered",
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to update admin profile",
    });
  }
};
