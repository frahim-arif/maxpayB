
const mongoose = require("mongoose");
const dns = require("node:dns");

dns.setServers(["8.8.8.8", "1.1.1.1"]);
require("dotenv").config();

const User = require("./app/models/User");
const Recharge = require("./app/models/Recharge");
const WalletTransaction = require("./app/models/WalletTransaction");

async function checkDatabase() {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    const totalUsers = await User.countDocuments();
    const totalAdmins = await User.countDocuments({ role: "admin" });
    const normalUsers = await User.countDocuments({ role: "user" });
    const totalRecharges = await Recharge.countDocuments();
    const totalWalletTransactions =
      await WalletTransaction.countDocuments();

    console.log("\n========== DATABASE REPORT ==========");
    console.log("Total Users:", totalUsers);
    console.log("Admin Accounts:", totalAdmins);
    console.log("Normal Users:", normalUsers);
    console.log("Total Recharges:", totalRecharges);
    console.log("Wallet Transactions:", totalWalletTransactions);
    console.log("=====================================\n");

    const users = await User.find()
      .select("name email role status wallet")
      .lean();

    console.table(users);
  } catch (error) {
    console.error("Database Error:", error.message);
  } finally {
    await mongoose.disconnect();
  }
}

checkDatabase();
