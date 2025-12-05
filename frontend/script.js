// ======================================================
// GLOBAL STATE
// ======================================================
let mediaRecorder = null;
let audioChunks = [];
let isRecording = false;
let currentCaseId = null;

// ======================================================
// DOM ELEMENTS
// ======================================================
const landingSection = document.getElementById("landing-section");
const triageSection = document.getElementById("triage-section");
const getStartedBtn = document.getElementById("get-started-btn");
const backBtn = document.getElementById("back-btn");
const micButton = document.getElementById("mic-button");
const statusText = document.getElementById("status-text");
const chatContainer = document.getElementById("chat-container");
const languageBadge = document.getElementById("language-badge");
const triageBadge = document.getElementById("triage-badge");
const spinner = document.getElementById("loading-spinner");

// ======================================================
// PAGE SWITCH
// ======================================================
getStartedBtn.addEventListener("click", () => {
  landingSection.classList.remove("active");
  triageSection.classList.add("active");
});

backBtn.addEventListener("click", () => {
  triageSection.classList.remove("active");
  landingSection.classList.add("active");
});

// ======================================================
// UI HELPERS
// ======================================================
function appendMessage(role, title, text) {
  const msg = document.createElement("div");
  msg.classList.add("message");
  msg.classList.add(role === "user" ? "user-message" : "ai-message");

  msg.innerHTML = `
    <div class="message-header">
      <span class="sender">${title}</span>
    </div>
    <div class="message-content">${text}</div>
  `;

  chatContainer.appendChild(msg);
  chatContainer.scrollTop = chatContainer.scrollHeight;
}

function setStatus(text) {
  statusText.textContent = text;
}

function updateLanguageBadge(code) {
  const map = {
    te: "Telugu",
    hi: "Hindi",
    ta: "Tamil",
    kn: "Kannada",
    ml: "Malayalam",
    mr: "Marathi",
    en: "English",
  };
  languageBadge.textContent = `Detected: ${map[code] || "Auto"}`;
}

function updateTriageBadge(level) {
  triageBadge.textContent = level;
  triageBadge.className = "triage-badge";

  if (level === "NO_NEED_TO_WORRY") {
    triageBadge.classList.add("triage-ok");
    triageBadge.textContent = "ROUTINE";
  } else if (level === "WORRY") {
    triageBadge.classList.add("triage-worry");
  } else if (level === "CRITICAL") {
    triageBadge.classList.add("triage-critical");
  } else if (level === "MOST_CRITICAL") {
    triageBadge.classList.add("triage-most-critical");
  }
}

// ======================================================
// SPINNER
// ======================================================
function showSpinner() {
  spinner.classList.remove("hidden");
}
function hideSpinner() {
  spinner.classList.add("hidden");
}

// ======================================================
// TTS FUNCTIONS (UPDATED)
// ======================================================
async function speakResponse(
  questions = [],
  instructions = [],
  language = "en"
) {
  try {
    if (questions.length === 0 && instructions.length === 0) return null;

    const res = await fetch("/api/tts/speak-response", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        questions: questions,
        instructions: instructions,
        language: language,
      }),
      signal: AbortSignal.timeout(15000), // 15 seconds timeout
    });

    if (!res.ok) {
      console.warn("TTS service failed");
      return null;
    }

    return await res.json();
  } catch (error) {
    console.warn("TTS error:", error.message);
    return null;
  }
}

function playAudioFromBase64(base64Audio) {
  if (!base64Audio) return;
  const audio = new Audio("data:audio/mp3;base64," + base64Audio);
  audio.play();
}

// ======================================================
// AUTO AMBULANCE TRIGGER
// ======================================================
function triggerAmbulance() {
  appendMessage(
    "assistant",
    "System",
    "🚑 Emergency detected. Calling 108 ambulance!"
  );
  if (/Android|iPhone/i.test(navigator.userAgent)) {
    window.location.href = "tel:108";
  } else {
    alert("Call 108 ambulance IMMEDIATELY");
  }
}

// ======================================================
// END OF CASE UI
// ======================================================
function endCaseUI() {
  triageSection.innerHTML = `
    <div class="case-end">
      <h2>Case Completed</h2>
      <p>Emergency response triggered.</p>
      <button onclick="window.location.reload()">Start New Case</button>
    </div>
  `;
}

// ======================================================
// RECORDING LOGIC
// ======================================================
let recordingStartTime = 0;
const MIN_RECORDING_DURATION = 1000; // 1 second minimum

async function startRecording() {
  if (isRecording) return;

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        sampleRate: 16000,
      },
    });

    mediaRecorder = new MediaRecorder(stream);
    audioChunks = [];
    isRecording = true;
    recordingStartTime = Date.now();

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) {
        audioChunks.push(e.data);
      }
    };

    mediaRecorder.onstop = () => {
      const recordingDuration = Date.now() - recordingStartTime;

      if (recordingDuration < MIN_RECORDING_DURATION) {
        setStatus("Recording too short. Please speak for at least 2 seconds.");
        stream.getTracks().forEach((t) => t.stop());
        isRecording = false;
        micButton.classList.remove("recording");
        hideSpinner();
        return;
      }

      if (audioChunks.length === 0) {
        setStatus("No audio recorded. Please try again.");
        stream.getTracks().forEach((t) => t.stop());
        isRecording = false;
        micButton.classList.remove("recording");
        hideSpinner();
        return;
      }

      const blob = new Blob(audioChunks, { type: "audio/webm" });
      processAudio(blob);
      stream.getTracks().forEach((t) => t.stop());
      isRecording = false;
      micButton.classList.remove("recording");
    };

    mediaRecorder.start();
    micButton.classList.add("recording");
    setStatus("Listening...");
  } catch (error) {
    console.error("Error starting recording:", error);
    setStatus("Microphone access denied. Please allow microphone access.");
    isRecording = false;
    micButton.classList.remove("recording");
  }
}

function stopRecording() {
  if (!isRecording) return;

  // Check if enough time has passed
  const recordingDuration = Date.now() - recordingStartTime;

  if (recordingDuration < 500) {
    // Less than 0.5 second
    setStatus("Please hold the mic longer");
    setTimeout(() => {
      if (mediaRecorder && isRecording) {
        mediaRecorder.stop();
      }
    }, 1000); // Wait a bit before stopping
  } else {
    setStatus("Processing...");
    mediaRecorder.stop();
  }
}

micButton.addEventListener("mousedown", startRecording);
window.addEventListener("mouseup", stopRecording);
micButton.addEventListener("touchstart", startRecording);
window.addEventListener("touchend", stopRecording);

// ======================================================
// BACKEND CALLS
// ======================================================
async function callASR(blob) {
  const fd = new FormData();
  fd.append("audio", blob, "rec.webm");
  const res = await fetch("/api/asr", { method: "POST", body: fd });
  return res.json();
}

async function callTranslate(text, lang) {
  const res = await fetch("/api/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ transcript: text, language: lang }),
  });
  return res.json();
}

async function callRespond(originalTranscript, englishTranscript, language) {
  if (!currentCaseId) currentCaseId = "case_" + Date.now();
  const res = await fetch("/api/respond", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      caseId: currentCaseId,
      originalTranscript,
      englishTranscript,
      language,
    }),
  });
  return res.json();
}

// ======================================================
// MAIN PIPELINE WITH ENHANCED TTS
// ======================================================
// ======================================================
// MAIN PIPELINE WITH ENHANCED TTS
// ======================================================
async function processAudio(blob) {
  try {
    showSpinner();
    appendMessage("user", "You", "⏳ Processing...");

    // 1) STT
    const asr = await callASR(blob);
    if (!asr.success) {
      throw new Error("ASR failed: " + (asr.error || "Unknown error"));
    }

    updateLanguageBadge(asr.language);
    appendMessage("user", "ASHA Worker", asr.transcript);

    // 2) Translation
    const translate = await callTranslate(asr.transcript, asr.language);
    const english = translate.english || asr.transcript;

    // 3) Triage
    const result = await callRespond(asr.transcript, english, asr.language);

    if (!result.success) {
      throw new Error("Triage failed: " + (result.error || "Unknown error"));
    }

    updateTriageBadge(result.triageLevel);

    // Build UI text
    let html = "";
    if (result.questions?.length) {
      html +=
        "<b>Questions:</b><br>" +
        result.questions.map((q) => "• " + q).join("<br>") +
        "<br><br>";
    }
    if (result.localInstructions?.length) {
      html +=
        "<b>Local Instructions:</b><br>" +
        result.localInstructions.map((s) => "• " + s).join("<br>") +
        "<br><br>";
    }
    if (result.englishInstructions?.length) {
      html +=
        "<b>English Instructions:</b><br>" +
        result.englishInstructions.map((s) => "• " + s).join("<br>");
    }

    appendMessage("assistant", "AI Assistant", html);

    // 4) TTS - SPEAK QUESTIONS AND INSTRUCTIONS PROPERLY
    if (result.needsMoreInfo && result.questions?.length > 0) {
      // If we need more info, speak questions first
      setStatus("Please answer the questions...");

      const ttsResponse = await speakResponse(
        result.questions,
        [], // No instructions yet
        asr.language === "auto" ? "en" : asr.language // Convert "auto" to "en"
      );

      if (ttsResponse?.audioBase64) {
        playAudioFromBase64(ttsResponse.audioBase64);
      } else if (ttsResponse?.fallback) {
        // Fallback: Just show message
        console.warn("TTS failed, using fallback");
      }
    } else if (!result.needsMoreInfo && result.localInstructions?.length > 0) {
      // If we have enough info, speak instructions
      setStatus("Follow these instructions...");

      const ttsResponse = await speakResponse(
        [], // No questions
        result.localInstructions,
        asr.language === "auto" ? "en" : asr.language // Convert "auto" to "en"
      );

      if (ttsResponse?.audioBase64) {
        playAudioFromBase64(ttsResponse.audioBase64);
      } else if (ttsResponse?.fallback) {
        // Fallback: Just show message
        console.warn("TTS failed, using fallback");
      }
    }

    // 5) Emergency auto trigger
    if (result.ambulance?.shouldCall108) {
      triggerAmbulance();
      endCaseUI();
      hideSpinner();
      return;
    }

    setStatus("Hold mic & speak next symptoms");
    hideSpinner();
  } catch (err) {
    hideSpinner();
    console.error("Pipeline error:", err);
    appendMessage(
      "assistant",
      "AI Assistant",
      "❗ " +
        (err.message || "I could not understand. Please speak again clearly.")
    );
    setStatus("Try again");
  }
}

// ======================================================
// FALLBACK TTS FUNCTION (keep for backward compatibility)
// ======================================================
async function callTTS(text, language = "en", type = "instructions") {
  try {
    if (!text || text.trim().length < 3) return null;

    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: text.substring(0, 300),
        language: language,
        type: type,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      console.warn("TTS service failed");
      return null;
    }

    return await res.json();
  } catch (error) {
    console.warn("TTS error:", error.message);
    return null;
  }
}
