
const express = require("express");
const router = express.Router();

const authController = require("../controllers/auth.controller");

// Email OTP routes
router.post("/send-otp", authController.sendOTP);
router.post("/verify-otp", authController.verifyOTP);

// Mobile + Password routes
router.post("/register", authController.register);
router.post("/login", authController.login);

module.exports = router;
