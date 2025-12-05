const express = require("express");
const axios = require("axios");
const router = express.Router();

// Indian language voice mapping - with language-specific voices where available
const VOICE_MAP = {
  // English - US voice (clear, natural)
  en: "en-US-matthew",

  // Hindi - Use Indian English with slower rate
  hi: "en-US-matthew",

  // Telugu - Use clear US voice with slower rate
  te: "en-US-matthew",

  // Tamil
  ta: "en-US-matthew",

  // Kannada
  kn: "en-US-matthew",

  // Malayalam
  ml: "en-US-matthew",
};

// Default to US English voice
const DEFAULT_VOICE = "en-US-matthew";

// Get valid voice for language
function getValidVoice(language) {
  // If language is auto or not recognized, use default
  if (!language || language === "auto" || language === "Auto") {
    return DEFAULT_VOICE;
  }

  const voice = VOICE_MAP[language.toLowerCase()];
  return voice || DEFAULT_VOICE;
}

// Main TTS endpoint
router.post("/", async (req, res) => {
  try {
    const { text, language = "en", type = "instructions" } = req.body;

    if (!text || text.trim().length === 0) {
      return res.status(400).json({ error: "Text is required" });
    }

    // Get valid voice
    const voiceId = getValidVoice(language);

    // Prepare text for TTS - SLOWER SPEECH
    let ttsText = prepareTextForTTS(text.trim(), language, type);

    // Limit text length to avoid API issues
    if (ttsText.length > 300) {
      ttsText = ttsText.substring(0, 300) + "...";
    }

    const url = "https://global.api.murf.ai/v1/speech/stream";

    const payload = {
      voiceId: voiceId,
      text: ttsText,
      model: "FALCON",
      format: "MP3",
      sampleRate: 24000,
      channelType: "MONO",
      // Add rate control for slower speech - Murf accepts speed parameter
      speed: 0.85, // Slower speed (0.5 to 2.0, where 1.0 is normal)
    };

    const headers = {
      "Content-Type": "application/json",
      "api-key": process.env.MURF_API_KEY,
    };

    console.log(
      `TTS Request: voice=${voiceId}, speed=0.85, chars=${ttsText.length}, lang=${language}`
    );

    // Request a stream
    const response = await axios.post(url, payload, {
      headers,
      responseType: "stream",
      timeout: 30000,
    });

    // Collect audio chunks
    let chunks = [];

    response.data.on("data", (chunk) => {
      chunks.push(chunk);
    });

    response.data.on("end", () => {
      const audioBuffer = Buffer.concat(chunks);
      const base64Audio = audioBuffer.toString("base64");

      res.json({
        success: true,
        audioBase64: base64Audio,
        voiceUsed: voiceId,
        language: language,
        speed: 0.85,
        textLength: ttsText.length,
      });
    });

    response.data.on("error", (err) => {
      console.error("Stream error:", err);
      res.status(500).json({ error: "TTS stream failed" });
    });
  } catch (err) {
    console.error("Murf TTS Error:", err.response?.data || err.message);

    // Return fallback
    res.status(500).json({
      success: false,
      error: "TTS generation failed",
      fallback: true,
      message: "Voice synthesis unavailable.",
    });
  }
});

// Speak questions and instructions - FIXED to speak LOCAL language text
router.post("/speak-response", async (req, res) => {
  try {
    const { questions = [], instructions = [], language = "en" } = req.body;

    if (
      (!questions || questions.length === 0) &&
      (!instructions || instructions.length === 0)
    ) {
      return res
        .status(400)
        .json({ error: "Either questions or instructions required" });
    }

    // Get valid voice
    const voiceId = getValidVoice(language);

    // IMPORTANT: Speak the actual LOCAL language text, NOT English instructions
    let fullText = "";

    if (questions.length > 0) {
      // Just speak the questions directly, no English intro
      questions.forEach((q, i) => {
        fullText += q;
        if (!q.endsWith("?") && !q.endsWith(".") && !q.endsWith("!")) {
          fullText += "? ";
        } else {
          fullText += " ";
        }
      });
    }

    if (instructions.length > 0) {
      if (questions.length > 0) {
        fullText += " ... "; // Small pause between questions and instructions
      }
      // Just speak the instructions directly, no English intro
      instructions.forEach((inst, i) => {
        fullText += inst;
        if (!inst.endsWith(".") && !inst.endsWith("!")) {
          fullText += ". ";
        } else {
          fullText += " ";
        }
      });
    }

    // Limit length
    if (fullText.length > 500) {
      fullText = fullText.substring(0, 500) + " ...";
    }

    const url = "https://global.api.murf.ai/v1/speech/stream";

    const payload = {
      voiceId: voiceId,
      text: fullText,
      model: "FALCON",
      format: "MP3",
      sampleRate: 24000,
      channelType: "MONO",
      speed: 0.85, // SLOWER SPEECH for clarity
    };

    const headers = {
      "Content-Type": "application/json",
      "api-key": process.env.MURF_API_KEY,
    };

    console.log(
      `TTS Speak-Response: voice=${voiceId}, speed=0.85, ${questions.length}Q + ${instructions.length}I, lang=${language}`
    );

    const response = await axios.post(url, payload, {
      headers,
      responseType: "stream",
      timeout: 40000,
    });

    let chunks = [];

    response.data.on("data", (chunk) => {
      chunks.push(chunk);
    });

    response.data.on("end", () => {
      const audioBuffer = Buffer.concat(chunks);
      const base64Audio = audioBuffer.toString("base64");

      res.json({
        success: true,
        audioBase64: base64Audio,
        voiceUsed: voiceId,
        language: language,
        speed: 0.85,
        hasQuestions: questions.length > 0,
        hasInstructions: instructions.length > 0,
        textLength: fullText.length,
      });
    });

    response.data.on("error", (err) => {
      console.error("Stream error:", err);
      res.status(500).json({ error: "TTS stream failed" });
    });
  } catch (err) {
    console.error("TTS Speak-Response Error:", err.message);

    res.status(500).json({
      success: false,
      error: "Voice response failed",
      fallback: true,
    });
  }
});

// Helper to prepare text for natural-sounding TTS with PAUSES
function prepareTextForTTS(text, language, type) {
  if (!text) return "";

  let preparedText = text;

  // For Indian languages, add natural pauses
  if (language !== "en") {
    // Add commas or pauses for better pronunciation
    preparedText = preparedText
      .replace(/\./g, ". ... ") // Add pause after periods
      .replace(/\?/g, "? ... ") // Add pause after questions
      .replace(/\!/g, "! ... "); // Add pause after exclamations
  }

  // Ensure text ends properly
  if (
    !preparedText.trim().endsWith(".") &&
    !preparedText.trim().endsWith("?") &&
    !preparedText.trim().endsWith("!")
  ) {
    preparedText += ".";
  }

  return preparedText.trim();
}

// Simple TTS for single text (fallback)
router.post("/simple", async (req, res) => {
  try {
    const { text, language = "en", speed = 0.85 } = req.body;

    if (!text || text.trim().length === 0) {
      return res.status(400).json({ error: "Text is required" });
    }

    const voiceId = getValidVoice(language);

    const url = "https://global.api.murf.ai/v1/speech/stream";

    const payload = {
      voiceId: voiceId,
      text: text.substring(0, 300),
      model: "FALCON",
      format: "MP3",
      sampleRate: 24000,
      channelType: "MONO",
      speed: Math.max(0.5, Math.min(2.0, parseFloat(speed) || 0.85)), // Ensure valid speed
    };

    const headers = {
      "Content-Type": "application/json",
      "api-key": process.env.MURF_API_KEY,
    };

    const response = await axios.post(url, payload, {
      headers,
      responseType: "stream",
      timeout: 20000,
    });

    let chunks = [];

    response.data.on("data", (chunk) => {
      chunks.push(chunk);
    });

    response.data.on("end", () => {
      const audioBuffer = Buffer.concat(chunks);
      const base64Audio = audioBuffer.toString("base64");

      res.json({
        success: true,
        audioBase64: base64Audio,
        voiceUsed: voiceId,
        speed: payload.speed,
      });
    });

    response.data.on("error", (err) => {
      console.error("Simple TTS error:", err);
      res.status(500).json({ error: "TTS failed" });
    });
  } catch (err) {
    console.error("Simple TTS Error:", err.message);
    res.status(500).json({ error: "TTS generation failed" });
  }
});

module.exports = router;
