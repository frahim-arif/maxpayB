
const Commission = require("../models/Commission");

// CREATE OR UPDATE COMMISSION
exports.createCommission = async (req, res) => {
  try {
    const {
      service,
      operator = "All",
      commissionType = "Percent",
      providerCommission = 0,
      retailerCommission = 0,
      ownerCommission = 0,
      status = "Active",
    } = req.body;

    // Required field validation
    if (!service) {
      return res.status(400).json({
        success: false,
        message: "Service is required",
      });
    }

    // Allowed values
    const validServices = ["Recharge", "BBPS", "DMT", "Wallet"];
    const validOperators = ["All", "Jio", "Airtel", "Vi", "BSNL"];
    const validTypes = ["Flat", "Percent"];
    const validStatuses = ["Active", "Inactive"];

    if (!validServices.includes(service)) {
      return res.status(400).json({
        success: false,
        message: "Invalid service",
      });
    }

    if (!validOperators.includes(operator)) {
      return res.status(400).json({
        success: false,
        message: "Invalid operator",
      });
    }

    if (!validTypes.includes(commissionType)) {
      return res.status(400).json({
        success: false,
        message: "Invalid commission type",
      });
    }

    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid commission status",
      });
    }

    // Numeric validation
    const provider = Number(providerCommission);
    const retailer = Number(retailerCommission);
    const owner = Number(ownerCommission);

    const values = [provider, retailer, owner];

    if (
      values.some(
        (value) => !Number.isFinite(value) || value < 0
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Commission values must be valid non-negative numbers",
      });
    }

    // Percentage validation
    if (
      commissionType === "Percent" &&
      values.some((value) => value > 100)
    ) {
      return res.status(400).json({
        success: false,
        message: "Percentage cannot be greater than 100",
      });
    }

    // Retailer + Owner commission cannot exceed provider commission
    if (retailer + owner > provider) {
      return res.status(400).json({
        success: false,
        message:
          "Retailer and owner commission cannot exceed provider commission",
      });
    }

    // Save or update existing service/operator rule
    const commission = await Commission.findOneAndUpdate(
      {
        service,
        operator,
      },
      {
        $set: {
          service,
          operator,
          commissionType,
          providerCommission: provider,
          retailerCommission: retailer,
          ownerCommission: owner,
          status,
        },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );

    return res.status(200).json({
      success: true,
      message: "Commission settings saved successfully",
      commission,
    });
  } catch (error) {
    console.error("Create Commission Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to save commission settings",
      error: error.message,
    });
  }
};


// GET ALL COMMISSION SETTINGS
exports.getCommissions = async (req, res) => {
  try {
    const commissions = await Commission.find()
      .sort({ service: 1, operator: 1, createdAt: -1 });

    return res.status(200).json({
      success: true,
      total: commissions.length,
      commissions,
    });
  } catch (error) {
    console.error("Get Commissions Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch commission settings",
      error: error.message,
    });
  }
};
// GET ACTIVE RETAILER COMMISSION RULES FOR USER WALLET
exports.getRetailerCommissionRules = async (req, res) => {
  try {
    const commissions = await Commission.find({
      status: "Active",
    })
      .select("service operator commissionType retailerCommission status")
      .sort({ service: 1, operator: 1 });

    return res.status(200).json({
      success: true,
      total: commissions.length,
      commissions,
    });
  } catch (error) {
    console.error("Get Retailer Commission Rules Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch retailer commission rules",
    });
  }
};
