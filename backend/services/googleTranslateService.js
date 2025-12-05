const axios = require("axios");

class GoogleTranslateService {
  constructor() {
    this.apiKey = process.env.GOOGLE_TRANSLATE_API_KEY;
    this.baseURL = "https://translation.googleapis.com/language/translate/v2";

    if (!this.apiKey) {
      console.warn("⚠️ GOOGLE_TRANSLATE_API_KEY not found in .env");
    }
  }

  async translate(text, targetLang = "en", sourceLang = null) {
    try {
      console.log(
        `Google Translate: "${text.substring(0, 30)}..." ${
          sourceLang || "auto"
        } → ${targetLang}`
      );

      const response = await axios.post(
        this.baseURL,
        {
          q: text,
          target: targetLang,
          source: sourceLang,
          format: "text",
        },
        {
          params: {
            key: this.apiKey,
          },
          headers: {
            "Content-Type": "application/json",
          },
          timeout: 10000,
        }
      );

      const translation = response.data.data.translations[0];

      return {
        success: true,
        text: translation.translatedText,
        source: translation.detectedSourceLanguage || sourceLang,
        target: targetLang,
        service: "google-translate",
      };
    } catch (error) {
      console.error("Google Translate Error:", {
        status: error.response?.status,
        data: error.response?.data,
        message: error.message,
      });

      if (error.response?.status === 403) {
        throw new Error(
          "Google API key invalid or quota exceeded. Check billing."
        );
      }

      throw error;
    }
  }

  async detectLanguage(text) {
    try {
      const response = await axios.post(
        `${this.baseURL}/detect`,
        {
          q: text,
        },
        {
          params: {
            key: this.apiKey,
          },
        }
      );

      const detection = response.data.data.detections[0][0];

      return {
        language: detection.language,
        confidence: detection.confidence,
        service: "google",
      };
    } catch (error) {
      // Fallback to simple detection
      return {
        language: this.simpleDetect(text),
        confidence: 0.7,
        service: "fallback",
      };
    }
  }

  simpleDetect(text) {
    if (!text) return "en";

    // Indian language detection by script
    if (/[\u0C00-\u0C7F]/.test(text)) return "te"; // Telugu
    if (/[\u0B80-\u0BFF]/.test(text)) return "ta"; // Tamil
    if (/[\u0900-\u097F]/.test(text)) return "hi"; // Hindi
    if (/[\u0C80-\u0CFF]/.test(text)) return "kn"; // Kannada
    if (/[\u0D00-\u0D7F]/.test(text)) return "ml"; // Malayalam
    if (/[\u0980-\u09FF]/.test(text)) return "bn"; // Bengali
    if (/[\u0A80-\u0AFF]/.test(text)) return "gu"; // Gujarati

    return "en"; // Default to English
  }

  async healthCheck() {
    try {
      // Test with a simple translation
      const result = await this.translate("hello", "es", "en");
      return {
        status: "healthy",
        service: "google-translate",
        api_key: this.apiKey ? "present" : "missing",
      };
    } catch (error) {
      return {
        status: "unhealthy",
        error: error.message,
        suggestion: "Check GOOGLE_TRANSLATE_API_KEY in .env",
      };
    }
  }
}

module.exports = new GoogleTranslateService();
