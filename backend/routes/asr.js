const express = require("express");
const multer = require("multer");
const groqWhisperService = require("../services/groqWhisperService");

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

// Main ASR endpoint - Groq Whisper primary, Deepgram fallback
router.post("/", upload.single("audio"), async (req, res) => {
  try {
    console.log("=== ASR Request ===");

    if (!req.file) {
      return res.status(400).json({ error: "Audio file required" });
    }

    console.log("File:", {
      name: req.file.originalname,
      type: req.file.mimetype,
      size: req.file.size + " bytes",
    });

    const audioBuffer = req.file.buffer;
    let result;
    let serviceUsed = "groq-whisper";

    // TRY GROQ WHISPER FIRST
    try {
      console.log("Trying Groq Whisper...");

      // Convert audio to WAV if needed (Whisper prefers WAV)
      const processedBuffer = await convertToWavIfNeeded(
        audioBuffer,
        req.file.mimetype
      );

      result = await groqWhisperService.transcribe(processedBuffer, "auto");

      console.log("Groq Whisper Success:", {
        language: result.detectedLanguage,
        transcript:
          result.transcript.substring(0, 100) +
          (result.transcript.length > 100 ? "..." : ""),
        confidence: result.confidence,
      });
    } catch (groqError) {
      console.log("Groq failed:", groqError.message);
      console.log("Falling back to Deepgram...");
      serviceUsed = "deepgram";

      // FALLBACK: Use Deepgram
      result = await transcribeWithDeepgram(audioBuffer, req.file.mimetype);
    }

    // Script analysis
    const scriptAnalysis = analyzeScript(
      result.transcript,
      result.detectedLanguage
    );

    res.json({
      success: true,
      transcript: result.transcript,
      language: result.detectedLanguage,
      confidence: result.confidence,
      service: serviceUsed,
      script_analysis: scriptAnalysis,
      model: serviceUsed === "groq-whisper" ? "whisper-large-v3" : "nova-3",
    });
  } catch (err) {
    console.error("=== ASR ERROR ===", err.message);
    res.status(500).json({
      success: false,
      error: "Transcription failed",
      details: err.message,
      suggestion: "Try recording again with clearer audio",
    });
  }
});

// Helper to convert audio to WAV (Whisper works best with WAV)
async function convertToWavIfNeeded(audioBuffer, mimeType) {
  // For now, return as-is
  // In production, use ffmpeg or audio conversion library
  return audioBuffer;
}

// Deepgram fallback
async function transcribeWithDeepgram(audioBuffer, mimeType) {
  const axios = require("axios");

  try {
    const response = await axios.post(
      "https://api.deepgram.com/v1/listen?model=nova-3&detect_language=true&smart_format=true",
      audioBuffer,
      {
        headers: {
          Authorization: `Token ${process.env.DEEPGRAM_API_KEY}`,
          "Content-Type": mimeType || "audio/mpeg",
        },
        timeout: 30000,
      }
    );

    return {
      transcript:
        response.data?.results?.channels?.[0]?.alternatives?.[0]?.transcript ||
        "",
      detectedLanguage:
        response.data?.results?.channels?.[0]?.detected_language,
      confidence:
        response.data?.results?.channels?.[0]?.alternatives?.[0]?.confidence ||
        0,
    };
  } catch (error) {
    throw error;
  }
}

// Script analysis
function analyzeScript(text, detectedLang) {
  const scripts = {
    telugu: /[\u0C00-\u0C7F]/,
    tamil: /[\u0B80-\u0BFF]/,
    kannada: /[\u0C80-\u0CFF]/,
    malayalam: /[\u0D00-\u0D7F]/,
    devanagari: /[\u0900-\u097F]/,
    latin: /[a-zA-Z]/,
  };

  const detectedScripts = [];
  for (const [script, regex] of Object.entries(scripts)) {
    if (regex.test(text)) {
      detectedScripts.push(script);
    }
  }

  const languageToScript = {
    te: "telugu",
    ta: "tamil",
    kn: "kannada",
    ml: "malayalam",
    hi: "devanagari",
    en: "latin",
  };

  const expectedScript = languageToScript[detectedLang];
  const hasExpectedScript =
    expectedScript && detectedScripts.includes(expectedScript);

  return {
    scripts: detectedScripts,
    expected_script: expectedScript,
    has_expected_script: hasExpectedScript,
    is_proper_script: detectedScripts.length > 0,
  };
}

// Health check
router.get("/health", async (req, res) => {
  try {
    const groqHealth = await groqWhisperService.healthCheck();

    res.json({
      status: "ok",
      services: {
        groq: groqHealth,
        deepgram: process.env.DEEPGRAM_API_KEY ? "configured" : "missing",
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
