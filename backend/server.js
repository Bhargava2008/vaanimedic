require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const path = require("path");

const app = express();
app.use(cors());
app.use(express.json());

// MongoDB connection
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB connected"))
  .catch((err) => console.error("Mongo Error:", err));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/index.html"));
});

// Routes
app.use("/api/asr", require("./routes/asr"));
app.use("/api/translate", require("./routes/translate"));
app.use("/api/respond", require("./routes/respond"));
app.use("/api/tts", require("./routes/tts"));
app.use("/api/cases", require("./routes/cases"));

app.use(express.static(path.join(__dirname, "../frontend")));

// Start server
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log("Server running on port " + PORT));
