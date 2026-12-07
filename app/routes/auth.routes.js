
const express = require("express");
const router = express.Router();

const authController = require("../controllers/auth.controller");

/* OTP AUTHENTICATION */
router.post("/send-otp", authController.sendOTP);
router.post("/verify-otp", authController.verifyOTP);

/* EXISTING EMAIL/PASSWORD AUTHENTICATION */
router.post("/register", authController.register);
router.post("/login", authController.login);
router.post("/reset-password", authController.resetPassword);

module.exports = router;
