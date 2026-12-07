const crypto = require("crypto");

/* ==========================
   Generate Secret Key
========================== */

const generateSecretKey = (timestamp) => {

  const encodedKey = Buffer.from(
    process.env.EKO_AUTHENTICATOR_KEY.trim()
  ).toString("base64");

  return crypto
    .createHmac("sha256", encodedKey)
    .update(timestamp)
    .digest("base64");

};

/* ==========================
   Generate Common Eko Headers
========================== */

exports.generateEkoHeaders = () => {

  const timestamp = Date.now().toString();

  return {

    developer_key:
      process.env.EKO_DEVELOPER_KEY.trim(),

    "secret-key":
      generateSecretKey(timestamp),

    "secret-key-timestamp":
      timestamp,

  };

};

/* ==========================
   Generate Complete Headers
========================== */

exports.generateHeaders = (
  extraHeaders = {}
) => {

  return {

    ...exports.generateEkoHeaders(),

    ...extraHeaders,

  };

};