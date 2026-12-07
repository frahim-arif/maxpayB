const mongoose = require("mongoose");
const dns = require("node:dns");
const bcrypt = require("bcryptjs");
const readline = require("readline");

dns.setServers(["8.8.8.8", "1.1.1.1"]);
require("dotenv").config();

const User = require("./app/models/User");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function ask(question) {
  return new Promise((resolve) => {
    rl.question(question, resolve);
  });
}

async function createAdmin() {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    console.log("\n===== CREATE ADMIN ACCOUNT =====\n");

    const name = (await ask("Admin Name: ")).trim();
    const email = (await ask("Admin Email: ")).trim().toLowerCase();
    const password = await ask("New Admin Password: ");

    if (!name || !email || !password) {
      throw new Error("All fields are required.");
    }

    if (password.length < 8) {
      throw new Error("Password must be at least 8 characters.");
    }

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      throw new Error(
        "This email already exists. Choose a new email. Existing account was not changed."
      );
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const admin = await User.create({
      name,
      email,
      password: hashedPassword,
      role: "admin",
      status: "Active",
    });

    console.log("\nAdmin account created successfully!");
    console.log("Name:", admin.name);
    console.log("Email:", admin.email);
    console.log("Role:", admin.role);
    console.log("Status:", admin.status);

  } catch (error) {
    console.error("\nError:", error.message);
  } finally {
    rl.close();
    await mongoose.disconnect();
  }
}

createAdmin();