
// routes/newrouter.js
const express = require("express");
const router = express.Router();              // Router(), NOT express()
const { newController} = require("../controllers/newController");
const { newPostController} = require("../controllers/newPostController")

router.get("/", newController);      // by name, no () — don't call it
router.post("/", newPostController)

module.exports = router;