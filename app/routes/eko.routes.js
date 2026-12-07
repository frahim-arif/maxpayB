const express = require("express");
const axios = require("axios");
const { generateEkoHeaders } = require("../utils/ekoAuth");

const router = express.Router();

/* TEST ROUTE */
router.get("/test", (req, res) => {
  res.json({
    success: true,
    message: "Eko route working",
  });
});

/* BALANCE CHECK */
router.get("/balance", async (req, res) => {
  try {
    const mobile = process.env.EKO_INITIATOR_ID;

    const url =
      `${process.env.EKO_BASE_URL}/v1/customers/mobile_number:${mobile}/balance`;

    const headers = {
      ...generateEkoHeaders(),
      initiator_id: process.env.EKO_INITIATOR_ID,
    };

    const response = await axios.get(url, {
      headers,
      params: {
        initiator_id: process.env.EKO_INITIATOR_ID,
      },
    });

    res.json({
      success: true,
      url,
      headersSent: {
        developer_key: headers.developer_key,
        initiator_id: headers.initiator_id,
      },
      data: response.data,
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Eko API Error",
      error: error.response?.data || error.message,
    });
  }
});
module.exports = router;