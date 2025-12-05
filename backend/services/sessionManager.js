const sessions = {}; // { caseId: {...state} }

function startSession(caseId, language) {
  sessions[caseId] = {
    language,
    symptoms: [],
    answers: {},
    triageHistory: [],
    questionsAsked: [],
    lastTriageLevel: null,
    lastUserMessage: null,
    createdAt: Date.now(),
  };
}

function getSession(caseId) {
  return sessions[caseId] || null;
}

function updateSession(caseId, data) {
  if (!sessions[caseId]) return;
  sessions[caseId] = { ...sessions[caseId], ...data };
}

function endSession(caseId) {
  delete sessions[caseId];
}

module.exports = {
  startSession,
  getSession,
  updateSession,
  endSession,
};
