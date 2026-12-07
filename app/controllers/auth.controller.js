
const User = require("../models/User");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const EmailOTP = require("../models/EmailOTP");

/* =====================================
   JWT TOKEN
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
      email: user.email || "",
      role: user.role,
    },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
};

/* =====================================
   EMAIL OTP CONFIGURATION
===================================== */

const OTP_EXPIRY = 5 * 60 * 1000;
const OTP_RESEND_DELAY = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

const normalizeEmail = (email) => {
  const value = String(email || "").trim().toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    return null;
  }

  return value;
};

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
   RESEND EMAIL API
===================================== */

const sendOTPEmail = async (email, otp, purpose) => {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  const fromEmail = (process.env.RESEND_FROM_EMAIL || "").trim();

  if (!apiKey) {
    throw new Error("RESEND_API_KEY is missing");
  }

  if (!fromEmail) {
    throw new Error("RESEND_FROM_EMAIL is missing");
  }

  const action =
    purpose === "register"
      ? "complete your registration"
      : "login";

  try {
    console.log("Sending MaxPay OTP through Resend API...");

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

        text: `Your MaxPay OTP is ${otp}. It is valid for 5 minutes. Do not share this OTP with anyone.`,

        html: `
          <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:25px;border:1px solid #e5e7eb;border-radius:12px;">
            <h2 style="color:#2563eb;">MaxPay</h2>
            <h3>Email Verification</h3>
            <p>Use the following OTP to ${action}.</p>

            <div style="font-size:32px;font-weight:bold;letter-spacing:8px;background:#eff6ff;color:#1d4ed8;padding:18px;text-align:center;border-radius:10px;">
              ${otp}
            </div>

            <p>This OTP expires in <b>5 minutes</b>.</p>

            <p style="color:#64748b;font-size:12px;">
              Never share your OTP with anyone.
            </p>
          </div>
        `,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      console.error("Resend API Error:", result);

      throw new Error(
        result.message || `Resend API failed: ${response.status}`
      );
    }

    console.log("MaxPay OTP email accepted by Resend:", result.id);

    return true;
  } catch (error) {
    console.error("Resend Email Error:", error.message);
    throw error;
  }
};

/* =====================================
   USER RESPONSE
===================================== */

const userResponse = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email || "",
  mobile: user.mobile || "",
  role: user.role,
  wallet: user.wallet,
});

/* =====================================
   SEND EMAIL OTP
   POST /api/auth/send-otp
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
        message: "Email already registered. Please login.",
      });
    }

    if (purpose === "login" && !existingUser) {
      return res.status(404).json({
        success: false,
        message: "Account not found. Please register first.",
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

    // Send email first. Save OTP only after Resend accepts the request.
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

    console.log(`Email OTP sent successfully to ${email}`);

    return res.status(200).json({
      success: true,
      message: "OTP sent successfully to your email",
      expiresIn: 300,
    });
  } catch (error) {
    console.error("Send Email OTP Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to send OTP email. Check email configuration.",
    });
  }
};

/* =====================================
   VERIFY EMAIL OTP
   POST /api/auth/verify-otp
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
        message: "OTP not found. Please request a new OTP.",
      });
    }

    if (Date.now() > record.expiresAt.getTime()) {
      await EmailOTP.deleteOne({ email });

      return res.status(400).json({
        success: false,
        message: "OTP expired. Please request a new OTP.",
      });
    }

    if (record.attempts >= OTP_MAX_ATTEMPTS) {
      await EmailOTP.deleteOne({ email });

      return res.status(429).json({
        success: false,
        message: "Too many incorrect attempts. Request a new OTP.",
      });
    }

    const submittedHash = hashOTP(otp, email);

    const storedHashBuffer = Buffer.from(record.hash, "hex");
    const submittedHashBuffer = Buffer.from(submittedHash, "hex");

    const isMatch =
      storedHashBuffer.length === submittedHashBuffer.length &&
      crypto.timingSafeEqual(storedHashBuffer, submittedHashBuffer);

    if (!isMatch) {
      record.attempts += 1;
      await record.save();

      if (record.attempts >= OTP_MAX_ATTEMPTS) {
        await EmailOTP.deleteOne({ email });
      }

      return res.status(400).json({
        success: false,
        message: "Incorrect OTP",
        attemptsRemaining: Math.max(
          0,
          OTP_MAX_ATTEMPTS - record.attempts
        ),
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
          message: "Email already registered. Please login.",
        });
      }

      user = await User.create({
        name,
        email,
        mobile: "",
        role: "user",
        status: "Active",
      });
    } else {
      if (!user) {
        await EmailOTP.deleteOne({ email });

        return res.status(404).json({
          success: false,
          message: "Account not found. Please register first.",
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

    return res.status(200).json({
      success: true,
      message:
        record.purpose === "register"
          ? "Registration successful"
          : "Login successful",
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
   EMAIL/PASSWORD REGISTER
===================================== */

exports.register = async (req, res) => {
  try {
    const { name, email, mobile, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Name, email and password are required",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters",
      });
    }

    const normalizedEmail = normalizeEmail(email);

    if (!normalizedEmail) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address",
      });
    }

    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email already registered",
      });
    }

    const normalizedMobile = mobile
      ? String(mobile).replace(/\D/g, "")
      : "";

    if (normalizedMobile && !/^[6-9]\d{9}$/.test(normalizedMobile)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid 10-digit mobile number",
      });
    }

    if (normalizedMobile) {
      const mobileExists = await User.findOne({
        mobile: normalizedMobile,
      });

      if (mobileExists) {
        return res.status(409).json({
          success: false,
          message: "Mobile number already registered",
        });
      }
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      mobile: normalizedMobile,
      password: hashedPassword,
      role: "user",
      status: "Active",
    });

    return res.status(201).json({
      success: true,
      message: "Registration successful",
      user: userResponse(user),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Account already exists",
      });
    }

    console.error("Register Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Registration failed",
    });
  }
};

/* =====================================
   EMAIL/PASSWORD LOGIN
===================================== */

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    const normalizedEmail = normalizeEmail(email);

    if (!normalizedEmail) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address",
      });
    }

    const user = await User.findOne({
      email: normalizedEmail,
    });

    if (!user || !user.password) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    if (user.status !== "Active") {
      return res.status(403).json({
        success: false,
        message: "Your account is blocked",
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const token = createToken(user);

    user.lastLogin = new Date();
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: userResponse(user),
    });
  } catch (error) {
    console.error("Login Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Login failed",
    });
  }
};

/* =====================================
   RESET PASSWORD
===================================== */

exports.resetPassword = async (req, res) => {
  try {
    const { email, newPassword } = req.body;

    if (!email || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "Email and new password are required",
      });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters",
      });
    }

    const normalizedEmail = normalizeEmail(email);

    if (!normalizedEmail) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address",
      });
    }

    const user = await User.findOne({
      email: normalizedEmail,
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    user.password = await bcrypt.hash(newPassword, 12);
    await user.save();

    return res.json({
      success: true,
      message: "Password updated successfully",
    });
  } catch (error) {
    console.error("Reset Password Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Password reset failed",
    });
  }
};
