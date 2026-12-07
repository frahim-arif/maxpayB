const express = require("express");
const router = express.Router();

const dmtController = require("../controllers/dmt.controller");

router.post("/transfer", dmtController.transferMoney);

router.get("/history/:userId", dmtController.getHistory);

module.exports = router;