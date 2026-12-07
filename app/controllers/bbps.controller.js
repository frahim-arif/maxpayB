const bbpsService = require("../services/bbps.service");

const BbpsTransaction = require("../models/bbps.model");
const User = require("../models/User");
const WalletTransaction = require("../models/WalletTransaction");
const Commission = require("../models/Commission");

/* =========================
   GET BBPS CATEGORIES
========================= */

exports.getCategories = async (req, res) => {
  try {
    const data = await bbpsService.getCategories();

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Categories fetch failed",
      error: error.response?.data || error.message,
    });
  }
};

/* =========================
   GET BBPS OPERATORS
========================= */

exports.getOperators = async (req, res) => {
  try {
    const { category, location } = req.query;

    if (!category) {
      return res.status(400).json({
        success: false,
        message: "Category required",
      });
    }

    const data = await bbpsService.getOperators(
      category,
      location
    );

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Operators fetch failed",
      error: error.response?.data || error.message,
    });
  }
};

/* =========================
   GET OPERATOR PARAMETERS
========================= */

exports.getOperatorParams = async (req, res) => {
  try {
    const { operatorId } = req.params;

    if (!operatorId) {
      return res.status(400).json({
        success: false,
        message: "Operator ID required",
      });
    }

    const data = await bbpsService.getOperatorParams(
      operatorId
    );

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Operator parameters fetch failed",
      error: error.response?.data || error.message,
    });
  }
};

/* =========================
   FETCH BILL
========================= */

exports.fetchBill = async (req, res) => {
  try {
    const {
      operatorId,
      mobile,
      account,
      customerName,
      userId,
      latitude,
      longitude,
    } = req.body;

    /* Validation */

    if (
      !operatorId ||
      !account ||
      !mobile ||
      !userId
    ) {
      return res.status(400).json({
        success: false,
        message: "Required fields missing",
      });
    }

    /* User */

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    /* Request Body */

    const body = {
      operator_id: operatorId,
      mobile,

      customer_name:
        customerName || user.name,

      account,

      latlong:
        latitude && longitude
          ? `${latitude},${longitude}`
          : "",

      user_code:
        process.env.EKO_USER_CODE,

      initiator_id:
        process.env.EKO_INITIATOR_ID,
    };

    /* Fetch */

    const response =
      await bbpsService.fetchBill(body);

    return res.status(200).json({
      success: true,
      message: "Bill fetched successfully",
      data: response,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Unable to fetch bill",
      error:
        error.response?.data ||
        error.message,
    });
  }
};

/* =========================
   PAY BILL
========================= */

exports.payBill = async (req, res) => {
  let user = null;
  let deductedAmount = 0;
  let clientRefId = null;

  try {
    const {
      userId,
      operatorId,
      billerId,
      mobile,
      account,
      amount,
      customerName,
      latitude,
      longitude,
    } = req.body;

    /* =========================
       VALIDATION
    ========================= */

    if (
      !userId ||
      !operatorId ||
      !billerId ||
      !mobile ||
      !account ||
      !amount
    ) {
      return res.status(400).json({
        success: false,
        message: "All fields are required",
      });
    }

    const paymentAmount = Number(amount);

    if (
      !Number.isFinite(paymentAmount) ||
      paymentAmount <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid amount",
      });
    }

    /* =========================
       USER
    ========================= */

    user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    /* =========================
       WALLET CHECK
    ========================= */

    if (user.wallet < paymentAmount) {
      return res.status(400).json({
        success: false,
        message: "Insufficient wallet balance",
      });
    }

    /* =========================
       WALLET DEDUCTION
    ========================= */

    const openingBalance = user.wallet;

    user.wallet -= paymentAmount;

    await user.save();

    deductedAmount = paymentAmount;

    const closingBalance = user.wallet;

    /* =========================
       CLIENT REFERENCE
    ========================= */

    clientRefId = "BBPS" + Date.now();

    /* =========================
       EKO REQUEST
    ========================= */

    const body = {
      client_ref_id: clientRefId,

      operator_id: operatorId,

      biller_id: billerId,

      utility_acc_no: account,

      mobile,

      amount: paymentAmount,

      customer_name:
        customerName || user.name,

      latlong:
        latitude && longitude
          ? `${latitude},${longitude}`
          : "",

      user_code:
        process.env.EKO_USER_CODE,

      initiator_id:
        process.env.EKO_INITIATOR_ID,
    };

    /* =========================
       API
    ========================= */

    const apiResponse =
      await bbpsService.payBill(body);

    /* =========================
       TRANSACTION STATUS
    ========================= */

    let transactionStatus = "Pending";

    if (
      apiResponse?.status === 0 ||
      apiResponse?.data?.status === "SUCCESS"
    ) {
      transactionStatus = "Success";
    } else if (
      apiResponse?.data?.status === "FAILED"
    ) {
      transactionStatus = "Failed";
    }

    /* =========================
       SAVE BBPS TRANSACTION
    ========================= */

    const bbps =
      await BbpsTransaction.create({
        userId,

        clientRefId,

        transactionId:
          apiResponse?.txnid || "",

        operatorId,

        billerId,

        mobile,

        utilityAccountNumber:
          account,

        customerName:
          customerName || user.name,

        amount: paymentAmount,

        status: transactionStatus,

        apiResponse,
      });

    /* =========================
       WALLET DEBIT HISTORY
    ========================= */

    await WalletTransaction.create({
      userId,

      transactionType: "Debit",

      service: "BBPS",

      amount: paymentAmount,

      openingBalance,

      closingBalance,

      referenceId: clientRefId,

      remark: "BBPS Bill Payment",

      status: "Success",
    });

    /* =========================
       COMMISSION
    ========================= */

    if (transactionStatus === "Success") {
      const commission =
        paymentAmount * 0.02;

      await Commission.create({
        userId,

        service: "BBPS",

        transactionId:
          clientRefId,

        amount: paymentAmount,

        commission,
      });
    }

    /* =========================
       REFUND IF FAILED
    ========================= */

    if (transactionStatus === "Failed") {
      const refundOpeningBalance =
        user.wallet;

      user.wallet += paymentAmount;

      await user.save();

      const refundClosingBalance =
        user.wallet;

      await WalletTransaction.create({
        userId,

        transactionType: "Credit",

        service: "BBPS",

        amount: paymentAmount,

        openingBalance:
          refundOpeningBalance,

        closingBalance:
          refundClosingBalance,

        referenceId:
          clientRefId,

        remark: "BBPS Refund",

        status: "Success",
      });
    }

    /* =========================
       FINAL RESPONSE
    ========================= */

    return res.status(200).json({
      success: true,

      message:
        transactionStatus === "Success"
          ? "Bill paid successfully"
          : transactionStatus === "Pending"
          ? "Payment initiated"
          : "Payment failed & wallet refunded",

      status: transactionStatus,

      transaction: bbps,

      api: apiResponse,
    });

  } catch (error) {

    /* =========================
       AUTO REFUND
       IF API CALL FAILED
    ========================= */

    try {
      if (
        user &&
        deductedAmount > 0
      ) {
        const refundOpeningBalance =
          user.wallet;

        user.wallet += deductedAmount;

        await user.save();

        const refundClosingBalance =
          user.wallet;

        await WalletTransaction.create({
          userId: user._id,

          transactionType: "Credit",

          service: "BBPS",

          amount: deductedAmount,

          openingBalance:
            refundOpeningBalance,

          closingBalance:
            refundClosingBalance,

          referenceId:
            clientRefId,

          remark:
            "BBPS Auto Refund",

          status: "Success",
        });
      }
    } catch (refundError) {
      console.log(
        "Refund Error:",
        refundError.message
      );
    }

    return res.status(500).json({
      success: false,

      message:
        "Bill payment failed",

      error:
        error.response?.data ||
        error.message,
    });
  }
};

/* =========================
   USER BBPS HISTORY
========================= */

exports.getHistory = async (req, res) => {
  try {
    const history =
      await BbpsTransaction.find({
        userId: req.params.userId,
      }).sort({
        createdAt: -1,
      });

    return res.json({
      success: true,
      history,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to fetch history",
      error: error.message,
    });
  }
};