
const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const EmailOTP = require("../models/EmailOTP");

/* =====================================
   HELPERS
===================================== */

const createToken = (user) => {
  if (
    !process.env.JWT_SECRET ||
    process.env.JWT_SECRET === "YOUR_STRONG_SECRET"
  ) {
    throw new Error("Please configure a strong JWT_SECRET in .env");
  }

  return jwt.sign(
    {
      id: user._id.toString(),
      mobile: user.mobile || "",
      email: user.email || "",
      role: user.role,
    },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
};

const normalizeMobile = (mobile) => {
  const value = String(mobile || "").replace(/\D/g, "");
  return /^[6-9]\d{9}$/.test(value) ? value : null;
};

const normalizeEmail = (email) => {
  const value = String(email || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
    ? value
    : null;
};

const userResponse = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email || "",
  mobile: user.mobile || "",
  role: user.role,
  status: user.status,
  wallet: user.wallet,
});

const OTP_EXPIRY = 5 * 60 * 1000;
const OTP_RESEND_DELAY = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

const hashOTP = (otp, email) => {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is missing");
  }

  return crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(`${email}:${otp}`)
    .digest("hex");
};

/* =====================================
   EXISTING EMAIL OTP SERVICE
===================================== */

const sendOTPEmail = async (email, otp, purpose) => {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  const fromEmail = (process.env.RESEND_FROM_EMAIL || "").trim();

  if (!apiKey || !fromEmail) {
    throw new Error("Resend email configuration is missing");
  }

  const action =
    purpose === "register"
      ? "complete your registration"
      : "login";

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: `MaxPay <${fromEmail}>`,
      to: [email],
      subject: "Your MaxPay OTP Verification Code",
      text: `Your MaxPay OTP is ${otp}. It is valid for 5 minutes. Do not share it.`,
      html: `
        <div style="font-family:Arial,sans-serif;padding:25px">
          <h2>MaxPay</h2>
          <h3>Email Verification</h3>
          <p>Use this OTP to ${action}.</p>
          <h1 style="letter-spacing:8px">${otp}</h1>
          <p>This OTP expires in 5 minutes.</p>
        </div>
      `,
    }),
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || "Resend API failed");
  }

  return true;
};

/* =====================================
   SEND EMAIL OTP
===================================== */

exports.sendOTP = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const purpose = req.body.purpose || "login";

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address",
      });
    }

    if (!["login", "register"].includes(purpose)) {
      return res.status(400).json({
        success: false,
        message: "Invalid OTP purpose",
      });
    }

    const existingUser = await User.findOne({ email });

    if (purpose === "register" && existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email already registered",
      });
    }

    if (purpose === "login" && !existingUser) {
      return res.status(404).json({
        success: false,
        message: "Account not found",
      });
    }

    if (existingUser && existingUser.status !== "Active") {
      return res.status(403).json({
        success: false,
        message: "Your account is blocked",
      });
    }

    const previousOTP = await EmailOTP.findOne({ email });

    if (
      previousOTP &&
      previousOTP.purpose === purpose &&
      Date.now() - previousOTP.createdAt.getTime() < OTP_RESEND_DELAY
    ) {
      return res.status(429).json({
        success: false,
        message: "Please wait 60 seconds before requesting another OTP",
      });
    }

    const otp = crypto.randomInt(100000, 1000000).toString();

    await sendOTPEmail(email, otp, purpose);

    await EmailOTP.findOneAndUpdate(
      { email },
      {
        $set: {
          hash: hashOTP(otp, email),
          purpose,
          createdAt: new Date(),
          expiresAt: new Date(Date.now() + OTP_EXPIRY),
          attempts: 0,
        },
      },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
      }
    );

    return res.json({
      success: true,
      message: "OTP sent successfully to your email",
      expiresIn: 300,
    });
  } catch (error) {
    console.error("Send Email OTP Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to send OTP email",
    });
  }
};

/* =====================================
   VERIFY EMAIL OTP
===================================== */

exports.verifyOTP = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const otp = String(req.body.otp || "").trim();
    const name = String(req.body.name || "").trim();

    if (!email || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({
        success: false,
        message: "Valid email and 6-digit OTP are required",
      });
    }

    const record = await EmailOTP.findOne({ email });

    if (!record) {
      return res.status(400).json({
        success: false,
        message: "OTP not found. Request a new OTP.",
      });
    }

    if (Date.now() > record.expiresAt.getTime()) {
      await EmailOTP.deleteOne({ email });
      return res.status(400).json({
        success: false,
        message: "OTP expired. Request a new OTP.",
      });
    }

    if (record.attempts >= OTP_MAX_ATTEMPTS) {
      await EmailOTP.deleteOne({ email });
      return res.status(429).json({
        success: false,
        message: "Too many attempts. Request a new OTP.",
      });
    }

    const submittedHash = hashOTP(otp, email);
    const storedBuffer = Buffer.from(record.hash, "hex");
    const submittedBuffer = Buffer.from(submittedHash, "hex");

    const isMatch =
      storedBuffer.length === submittedBuffer.length &&
      crypto.timingSafeEqual(storedBuffer, submittedBuffer);

    if (!isMatch) {
      record.attempts += 1;
      await record.save();

      return res.status(400).json({
        success: false,
        message: "Incorrect OTP",
        attemptsRemaining: Math.max(0, OTP_MAX_ATTEMPTS - record.attempts),
      });
    }

    let user = await User.findOne({ email });

    if (record.purpose === "register") {
      if (!name || name.length < 2) {
        return res.status(400).json({
          success: false,
          message: "Please enter your full name",
        });
      }

      if (user) {
        await EmailOTP.deleteOne({ email });
        return res.status(409).json({
          success: false,
          message: "Email already registered",
        });
      }

      user = await User.create({
        name,
        email,
        role: "user",
        status: "Active",
      });
    } else {
      if (!user) {
        await EmailOTP.deleteOne({ email });
        return res.status(404).json({
          success: false,
          message: "Account not found",
        });
      }

      if (user.status !== "Active") {
        await EmailOTP.deleteOne({ email });
        return res.status(403).json({
          success: false,
          message: "Your account is blocked",
        });
      }
    }

    user.lastLogin = new Date();
    await user.save();
    await EmailOTP.deleteOne({ email });

    const token = createToken(user);

    return res.json({
      success: true,
      message: "OTP verification successful",
      token,
      user: userResponse(user),
    });
  } catch (error) {
    console.error("Verify Email OTP Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "OTP verification failed",
    });
  }
};

/* =====================================
   MOBILE + PASSWORD REGISTER
   POST /api/auth/register
===================================== */

exports.register = async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const mobile = normalizeMobile(req.body.mobile);
    const password = String(req.body.password || "");

    if (name.length < 2) {
      return res.status(400).json({
        success: false,
        message: "Enter your full name",
      });
    }

    if (!mobile) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid 10-digit Indian mobile number",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters",
      });
    }

    const existingUser = await User.findOne({ mobile });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: existingUser.password
          ? "Mobile number already registered. Please login."
          : "An account already exists with this mobile number. Contact admin to set your password securely.",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({
      name,
      mobile,
      password: hashedPassword,
      role: "user",
      status: "Active",
      isMobileVerified: false,
    });

    user.lastLogin = new Date();
    await user.save();

    const token = createToken(user);

    return res.status(201).json({
      success: true,
      message: "Registration successful",
      token,
      user: userResponse(user),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Account already exists",
      });
    }

    console.error("Mobile Register Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Registration failed",
    });
  }
};


/* =====================================
   MOBILE + PASSWORD REGISTER
   POST /api/auth/register
===================================== */

exports.register = async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const mobile = normalizeMobile(req.body.mobile);
    const password = String(req.body.password || "");

    // Validate name
    if (name.length < 2) {
      return res.status(400).json({
        success: false,
        message: "Enter your full name",
      });
    }

    // Validate mobile
    if (!mobile) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid 10-digit Indian mobile number",
      });
    }

    // Validate password
    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters",
      });
    }

    // Check existing mobile account
    const existingUser = await User.findOne({ mobile }).lean();

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: existingUser.password
          ? "Mobile number already registered. Please login."
          : "An account already exists with this mobile number. Contact admin.",
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 12);

    // Create account
    const user = await User.create({
      name,
      mobile,
      password: hashedPassword,
      role: "user",
      status: "Active",
      isMobileVerified: false,
      lastLogin: new Date(),
    });

    // Generate token
    const token = createToken(user);

    return res.status(201).json({
      success: true,
      message: "Registration successful",
      token,
      user: userResponse(user),
    });

  } catch (error) {
    console.error("Mobile Register Error:", {
      code: error.code,
      keyPattern: error.keyPattern,
      keyValue: error.keyValue,
      message: error.message,
    });

    // MongoDB duplicate key error
    if (error.code === 11000) {
      const duplicateField = Object.keys(
        error.keyPattern || {}
      )[0];

      let message = "Account already exists.";

      if (duplicateField === "mobile") {
        message = "Mobile number already registered. Please login.";
      } else if (duplicateField === "email") {
        message = "Email already registered.";
      }

      return res.status(409).json({
        success: false,
        message,
        duplicateField: duplicateField || "unknown",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Registration failed. Please try again.",
    });
  }
};
