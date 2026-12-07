const express = require("express");
const router = express.Router();

const userController = require("../controllers/user.controller");

/* Update Profile */

router.put(
  "/update/:id",
  userController.updateProfile
);

module.exports = router;