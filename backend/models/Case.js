const mongoose = require("mongoose");

const CaseSchema = new mongoose.Schema({
  transcript: { type: String, required: true },
  triageLevel: { type: String, required: true },
  instructions: { type: [String], default: [] },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model("Case", CaseSchema);
