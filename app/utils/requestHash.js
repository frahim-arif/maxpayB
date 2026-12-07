const crypto = require("crypto");

exports.generateRequestHash = (
  utility_acc_no,
  amount,
  user_code
) => {

  const timestamp = Date.now().toString();

  return crypto
    .createHash("sha256")
    .update(
      `${timestamp}${utility_acc_no}${amount}${user_code}`
    )
    .digest("hex");

};