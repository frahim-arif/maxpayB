const crypto = require("crypto");

const timestamp = "1782880948044";
const authenticatorKey = "523d88b4-4099-4fd2-afdf-87271349b874";

const secret = crypto
  .createHmac("sha256", authenticatorKey)
  .update(timestamp)
  .digest("base64");

console.log("Generated Secret:");
console.log(secret);