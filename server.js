
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const dns = require("node:dns");
const path = require("path");

// Prefer IPv4 for SMTP connections
dns.setDefaultResultOrder("ipv4first");

// MongoDB DNS configuration
dns.setServers(["8.8.8.8", "1.1.1.1"]);

require("dotenv").config();

const server = express();

/* Middleware */
server.use(express.json());
server.use(express.urlencoded({ extended: true }));
server.use(cors());

server.use(
  "/uploads",
  express.static(path.join(__dirname, "uploads"))
);

/* Root Route */
server.get("/", (req, res) => {
  res.send("Recharge API Running 🚀");
});

/* Auth Middleware */
const { verifyToken } = require("./app/middleware/auth.middleware");

/* Routes */
const rechargeRoutes = require("./app/routes/recharge.routes");
const adminRoutes = require("./app/routes/admin.routes");
const ekoRoutes = require("./app/routes/eko.routes");
const dmtRoutes = require("./app/routes/dmt.routes");
const bbpsRoutes = require("./app/routes/bbps.routes");
const transactionRoutes = require("./app/routes/transactions.routes");
const walletRoutes = require("./app/routes/wallet.routes");
const authRoutes = require("./app/routes/auth.routes");
const userRoutes = require("./app/routes/user.routes");
const paymentRoutes = require("./app/routes/payment.routes");
const commissionRoutes = require("./app/routes/commission.routes");
const ownerEarningRoutes = require("./app/routes/ownerEarning.routes");
const withdrawalRoutes = require("./app/routes/withdrawal.routes");

/* Register Routes */
server.use("/api/transactions", transactionRoutes);
server.use("/api/auth", authRoutes);
server.use("/api/recharge", rechargeRoutes);
server.use("/api/admin", adminRoutes);
server.use("/api/eko", ekoRoutes);
server.use("/api/dmt", dmtRoutes);
server.use("/api/bbps", bbpsRoutes);
server.use("/api/wallet", walletRoutes);
server.use("/api/user", userRoutes);
server.use("/api/payment", paymentRoutes);
server.use("/api/commission", commissionRoutes);
server.use("/api/owner-earning", ownerEarningRoutes);
server.use("/api/withdrawal", withdrawalRoutes);

/* Protected Route */
server.get("/api/profile", verifyToken, (req, res) => {
  res.json({
    success: true,
    user: req.user,
  });
});

/* MongoDB Connection */
mongoose
  .connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 30000,
  })
  .then(() => {
    console.log("✅ MongoDB Connected");

    const PORT = process.env.PORT || 5000;

    server.listen(PORT, () => {
      console.log(`🚀 Server Running On Port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error("❌ Database Error:", err.message);
    process.exit(1);
  });
