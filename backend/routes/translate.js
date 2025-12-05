const express = require("express");
const router = express.Router();
const googleTranslate = require("../services/googleTranslateService");

router.post("/", async (req, res) => {
  try {
    const { transcript, language } = req.body;

    if (!transcript) {
      return res.status(400).json({
        success: false,
        error: "Transcript is required",
      });
    }

    console.log("Translation Request:", {
      length: transcript.length,
      languageHint: language || "auto",
    });

    // Step 1: Determine source language
    let sourceLanguage = language;
    if (!sourceLanguage || sourceLanguage === "auto") {
      const detection = await googleTranslate.detectLanguage(transcript);
      sourceLanguage = detection.language;
      console.log(
        `Detected: ${sourceLanguage} (confidence: ${detection.confidence})`
      );
    }

    // Step 2: Translate to English
    const result = await googleTranslate.translate(
      transcript,
      "en", // Always translate to English
      sourceLanguage
    );

    console.log("Translation successful");

    res.json({
      success: true,
      english: result.text,
      source_language: result.source,
      detected_language: sourceLanguage,
      service: "google-translate",
    });
  } catch (err) {
    console.error("Translation Error:", err.message);

    // Simple fallback for common medical terms
    const fallback = simpleMedicalFallback(req.body.transcript);

    res.json({
      success: true,
      english: fallback.text,
      source_language: fallback.source,
      service: "fallback",
      warning: "Used fallback translation",
    });
  }
});

// Simple fallback translator for medical terms
function simpleMedicalFallback(text) {
  if (!text) return { text: "", source: "en" };

  // Medical dictionary for common terms
  const dictionary = {
    // Telugu
    పేశన్ట్: "patient",
    రోగి: "patient",
    గుండె: "heart",
    గుండిల్లో: "in the chest",
    నొప్పి: "pain",
    నుప్పి: "pain",
    జ్వరం: "fever",
    తలనొప్పి: "headache",
    వాంతులు: "vomiting",
    "ఏమి చేయాలి": "what to do",
    "ఏబి చేయాలి": "what to do",
    డాక్టర్: "doctor",
    మందు: "medicine",
    హాస్పిటల్: "hospital",

    // Hindi
    मरीज: "patient",
    दर्द: "pain",
    बुखार: "fever",
    सिरदर्द: "headache",
    उल्टी: "vomiting",
    "क्या करें": "what to do",
    डॉक्टर: "doctor",
    दवा: "medicine",
    अस्पताल: "hospital",
    चोट: "injury",
    खून: "blood",

    // Common English medical terms (already in English)
    patient: "patient",
    pain: "pain",
    fever: "fever",
    headache: "headache",
    doctor: "doctor",
    hospital: "hospital",
    medicine: "medicine",
  };

  // Detect language from script
  let sourceLang = "en";
  if (/[\u0C00-\u0C7F]/.test(text)) sourceLang = "te";
  else if (/[\u0900-\u097F]/.test(text)) sourceLang = "hi";
  else if (/[\u0B80-\u0BFF]/.test(text)) sourceLang = "ta";

  // Apply dictionary translations
  let translated = text;
  for (const [word, translation] of Object.entries(dictionary)) {
    const regex = new RegExp(word, "gi");
    translated = translated.replace(regex, translation);
  }

  return {
    text: translated,
    source: sourceLang,
  };
}

// Health check endpoint
router.get("/health", async (req, res) => {
  try {
    const health = await googleTranslate.healthCheck();
    res.json(health);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
