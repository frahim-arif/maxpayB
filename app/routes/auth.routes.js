
const express = require("express");
const router = express.Router();

const authController = require("../controllers/auth.controller");

// Existing email OTP routes
router.post("/send-otp", authController.sendOTP);
router.post("/verify-otp", authController.verifyOTP);

// Mobile + Password authentication
router.post("/register", authController.register);
router.post("/login", authController.login);

module.exports = router;
