// Simple in-memory session store for triage cases

const sessions = new Map();

// Start a new session
function startSession(caseId, language = "auto") {
  sessions.set(caseId, {
    caseId,
    language,
    symptoms: [],
    answers: [],
    triageHistory: [],
    questionsAsked: [],
    lastTriageLevel: null,
    lastUserMessage: "",
    createdAt: Date.now(),
  });
}

// Get existing session
function getSession(caseId) {
  return sessions.get(caseId);
}

// End (delete) the session
function endSession(caseId) {
  sessions.delete(caseId);
}

// Update symptoms storage
function trackSymptoms(caseId, symptoms) {
  const session = sessions.get(caseId);
  if (!session) return;
  session.symptoms.push(...symptoms);
}

// Save an answer from ASHA
function saveAnswer(caseId, answer) {
  const session = sessions.get(caseId);
  if (!session) return;
  session.answers.push(answer);
}

module.exports = {
  startSession,
  getSession,
  endSession,
  trackSymptoms,
  saveAnswer,
};
