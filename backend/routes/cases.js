const express = require("express");
const router = express.Router();
const Case = require("../models/Case");

// Save case
router.post("/", async (req, res) => {
  try {
    const { transcript, triageLevel, instructions } = req.body;

    const newCase = await Case.create({
      transcript,
      triageLevel,
      instructions,
    });

    res.json({ success: true, id: newCase._id });
  } catch (err) {
    console.error("Save Case Error:", err);
    res.status(500).json({ error: "Failed to save case" });
  }
});

// Get all cases (for history page)
router.get("/", async (req, res) => {
  try {
    const cases = await Case.find().sort({ createdAt: -1 }).limit(50);
    res.json(cases);
  } catch (err) {
    console.error("Fetch Case Error:", err);
    res.status(500).json({ error: "Failed to fetch cases" });
  }
});

module.exports = router;
