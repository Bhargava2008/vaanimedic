const axios = require("axios");
const FormData = require("form-data");

class GroqWhisperService {
  constructor() {
    this.apiKey = process.env.GROQ_API_KEY;
    this.baseURL = "https://api.groq.com/openai/v1";
    this.model = "whisper-large-v3";
  }

  async transcribe(audioBuffer, language = null) {
    try {
      console.log(`Groq Whisper: Transcribing...`);

      const form = new FormData();
      form.append("file", audioBuffer, {
        filename: "audio.wav",
        contentType: "audio/wav",
      });
      form.append("model", this.model);

      if (language && language !== "auto") {
        form.append("language", language);
      }

      form.append("response_format", "json");

      const response = await axios.post(
        `${this.baseURL}/audio/transcriptions`,
        form,
        {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            ...form.getHeaders(),
          },
          timeout: 60000,
        }
      );

      console.log("Groq Whisper Response received");

      return {
        transcript: response.data.text.trim(),
        detectedLanguage: language || this.detectLanguage(response.data.text),
        confidence: 0.92,
        service: "groq-whisper",
        model: this.model,
        raw: response.data,
      };
    } catch (error) {
      console.error("Groq Whisper Error:", {
        message: error.message,
        status: error.response?.status,
        data: error.response?.data,
      });

      if (error.response?.status === 401) {
        throw new Error("Invalid Groq API key");
      }

      throw error;
    }
  }

  detectLanguage(text) {
    if (!text) return "en";

    if (/[\u0C00-\u0C7F]/.test(text)) return "te";
    if (/[\u0B80-\u0BFF]/.test(text)) return "ta";
    if (/[\u0900-\u097F]/.test(text)) return "hi";
    if (/[\u0C80-\u0CFF]/.test(text)) return "kn";
    if (/[\u0D00-\u0D7F]/.test(text)) return "ml";

    return "en";
  }

  async healthCheck() {
    try {
      const response = await axios.get(`${this.baseURL}/models`, {
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
        },
        timeout: 5000,
      });

      const hasWhisper = response.data.data.some((model) =>
        model.id.includes("whisper")
      );

      return {
        status: "healthy",
        service: "groq-whisper",
        whisper_available: hasWhisper,
      };
    } catch (error) {
      return {
        status: "unhealthy",
        error: error.message,
      };
    }
  }
}

// IMPORTANT: Export an INSTANCE of the class
module.exports = new GroqWhisperService();
