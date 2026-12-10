const dns = require("node:dns");
dns.setServers(["8.8.8.8", "1.1.1.1"]);
dns.setDefaultResultOrder("ipv4first");

require("dotenv").config();
require("dotenv").config();

const mongoose = require("mongoose");
const User = require("./app/models/User");
const bcrypt = require("bcryptjs");

async function checkUser() {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    const mobile = process.argv[2];

    if (!mobile) {
      console.log("Usage: node checkLoginUser.js MOBILE_NUMBER");
      return;
    }

    const user = await User.findOne({ mobile }).select(
      "name mobile role status password"
    );

    if (!user) {
      console.log("RESULT: USER NOT FOUND");
      return;
    }

    console.log("User found:", true);
    console.log("Name:", user.name);
    console.log("Mobile:", user.mobile);
    console.log("Role:", user.role);
    console.log("Status:", user.status);
    console.log("Password exists:", Boolean(user.password));
    console.log("Password hash format:", 
      user.password ? user.password.substring(0, 4) : "EMPTY"
    );

  } catch (error) {
    console.log("Error:", error.message);
  } finally {
    await mongoose.disconnect();
  }
}

checkUser();
