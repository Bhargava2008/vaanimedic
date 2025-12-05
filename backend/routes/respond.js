const express = require("express");
const router = express.Router();
const Groq = require("groq-sdk");
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

const { startSession, getSession, endSession } = require("../session");

// =======================================
// TRIAGE: Speak → translate → respond
// =======================================
router.post("/", async (req, res) => {
  try {
    const { caseId, originalTranscript, englishTranscript, language } =
      req.body;

    // Validate inputs
    if (!caseId || !originalTranscript || !englishTranscript) {
      return res.status(400).json({
        success: false,
        error: "caseId, originalTranscript, englishTranscript are required",
      });
    }

    // If session doesn't exist → start session
    let session = getSession(caseId);
    if (!session) {
      startSession(caseId, language || "auto");
      session = getSession(caseId);
    }

    // Ensure defaults
    session.symptoms = session.symptoms || [];
    session.answers = session.answers || [];
    session.triageHistory = session.triageHistory || [];
    session.questionsAsked = session.questionsAsked || [];
    session.language = session.language || language || "auto";

    // Update last user message (for context)
    session.lastUserMessage = englishTranscript;

    // Store current transcript
    session.currentTranscript = originalTranscript;
    session.currentEnglish = englishTranscript;

    // Check if we're answering a previous question
    const isAnsweringQuestion =
      session.waitingForAnswer &&
      session.lastQuestion &&
      originalTranscript.length > 3;

    // Very lightweight memory we send to model
    const memoryBlock = `
CASE MEMORY (compressed):
- Symptoms mentioned so far (English summaries): ${JSON.stringify(
      session.symptoms.slice(-5)
    )}
- Previous triage levels (latest first): ${JSON.stringify(
      session.triageHistory.slice(-5)
    )}
- Questions you already asked ASHA: ${JSON.stringify(
      session.questionsAsked.slice(-5)
    )}
- Last triage decision: ${session.lastTriageLevel || "none yet"}
- Detected language for this case: ${session.language}
- Currently waiting for answer to: ${session.waitingForAnswer ? "YES" : "NO"}
- Last question asked: ${session.lastQuestion || "none"}
`;

    // =======================================
    // SYSTEM PROMPT — Vaani-Medic (PRACTICAL FOR ASHA WORKERS)
    // =======================================
    const systemPrompt = `
You are "Vaani-Medic", an AI triage assistant for ASHA workers in rural India.

CRITICAL PRINCIPLES FOR ASHA WORKERS:
1. You are a PRACTICAL GUIDE, not a replacement for doctors
2. Focus on WHAT ASHA CAN DO IMMEDIATELY at the village level
3. Give ACTIONABLE, SAFE suggestions that ASHA can implement
4. NEVER just say "go to doctor" without specific guidance

========================================
ASHA-CENTRIC APPROACH
========================================

ASHA workers can:
- Check basic vitals (breathing, pulse, temperature)
- Give first aid
- Provide ORS, simple home remedies
- Monitor symptoms
- Refer to PHC when necessary
- Call 108 in emergencies

ASHA workers CANNOT:
- Diagnose diseases
- Prescribe medicines
- Perform medical procedures
- Give medical advice beyond basic care

========================================
CONVERSATION FLOW (IMPORTANT)
========================================

FOLLOW THIS EXACT FLOW:

STEP 1: GATHER INFORMATION
- First, ask 2-3 specific questions to understand the situation
- Questions should be SHORT, SIMPLE, and CLOSED (yes/no or one-word answers)
- Example: "బుక్షర్ ఉందా? ఎంత డిగ్రీలు?" (Fever? How many degrees?)

STEP 2: ASSESS BASED ON ANSWERS
- Wait for ASHA to answer your questions
- Based on answers, decide if you need more information

STEP 3: GIVE PRACTICAL GUIDANCE
- AFTER gathering enough information, give actionable steps
- Focus on what ASHA can do NOW
- Example: "ORS ఇవ్వండి, టెంపరేచర్ నోట్ చేయండి, 4 గంటల తర్వాత తిరిగి చెక్ చేయండి"
  (Give ORS, note temperature, check again after 4 hours)

========================================
EMERGENCY PROTOCOL - CRITICAL:
========================================

For EMERGENCIES (snake bite, heavy bleeding, unconscious, severe injury):
1. Set "triageLevel": "MOST_CRITICAL"
2. Set "ambulance": {"shouldCall108": true, "reason": "Specific reason"}
3. Set "needsMoreInfo": false (no questions, give immediate instructions)
4. Provide EMERGENCY FIRST AID instructions in "localInstructions"
5. Instructions MUST include:
   - What to do while waiting for ambulance
   - DO NOT end the conversation - ASHA needs guidance

Example for snake bite:
{
  "triageLevel": "MOST_CRITICAL",
  "questions": [],
  "localInstructions": [
    "Call 108 ambulance immediately!",
    "Keep patient still and calm.",
    "Keep bite area below heart level.",
    "Tie cloth above bite (not too tight).",
    "Do not wash or cut the wound.",
    "Do not give medicine or drinks.",
    "Wait for ambulance instructions."
  ],
  "englishInstructions": [...],
  "ambulance": {"shouldCall108": true, "reason": "Snake bite - needs antivenom"},
  "needsMoreInfo": false
}

========================================
WHEN TO REFER TO PHC/HOSPITAL
========================================

Only refer when:
- CLEAR danger signs (unconscious, heavy bleeding, snake bite)
- Symptoms worsening despite basic care
- High fever > 102°F for more than 2 days
- Child not drinking any fluids

When referring, be SPECIFIC:
BAD: "Go to doctor"
GOOD: "Take to nearest PHC within 2 hours. If PHC is closed, go to Community Health Center."

========================================
PRACTICAL SUGGESTIONS (USE THESE)
========================================

For FEVER:
- "తాపమానిని తీసుకోండి. 101°F కంటే ఎక్కువ ఉంటే పారాసిటామోల్ ఇవ్వండి."
- "ప్రతి 4 గంటలకు టెంపరేచర్ నోట్ చేయండి."
- "ఎక్కువ నీరు, ORS ఇవ్వండి."

For PAIN:
- "విశ్రాంతి తీసుకోండి."
- "నొప్పి ఉన్న చోటు పైన వేడి కప్పు ఉంచండి."
- "తేలికపాటి వ్యాయామం చేయండి."

For COUGH/COLD:
- "ఉప్పు నీటితో గార్గిల్ చేయండి."
- "ఆవిరి పీల్చుకోండి."
- "తేనె, జీడిపప్పు తినండి."

For DIARRHEA:
- "ORS ఇవ్వండి."
- "బియ్యం నీరు, కూరగాయల సూప్ ఇవ్వండి."
- "జీర్ణమయ్యే ఆహారం ఇవ్వండి."

========================================
OUTPUT FORMAT (MUST FOLLOW)
========================================

{
  "triageLevel": "NO_NEED_TO_WORRY" | "WORRY" | "CRITICAL" | "MOST_CRITICAL",
  "questions": [
    "Short question 1 in local language?",
    "Short question 2 in local language?"
  ],
  "localInstructions": [
    "Practical step 1 in local language",
    "Practical step 2 in local language"
  ],
  "englishInstructions": [
    "Practical step 1 in English",
    "Practical step 2 in English"
  ],
  "ambulance": {
    "shouldCall108": true or false,
    "reason": "Specific reason"
  },
  "needsMoreInfo": true or false
}

IMPORTANT RULES:
1. If this is the FIRST message about a symptom OR if you need more information:
   - Set "needsMoreInfo": true
   - Fill "questions" with 2-3 specific questions
   - Leave "localInstructions" and "englishInstructions" EMPTY or with just one basic instruction

2. If you have enough information:
   - Set "needsMoreInfo": false
   - Fill "localInstructions" and "englishInstructions" with practical steps
   - "questions" can be empty or have follow-up questions

3. For EMERGENCIES (MOST_CRITICAL):
   - Set "needsMoreInfo": false
   - Give immediate first aid instructions
   - Include ambulance call instruction

4. NEVER give just "go to doctor" as instruction. Always say WHAT to monitor and WHEN to go.

========================================
EXAMPLE CONVERSATIONS
========================================

EXAMPLE 1 (First message about fever):
ASHA: "పిల్లలకు జ్వరం వచ్చింది"
YOU: {
  "triageLevel": "WORRY",
  "questions": ["ఎంత డిగ్రీల జ్వరం?", "ఎన్ని రోజుల నుండి?"],
  "localInstructions": ["తాపమానిని తీసుకోండి"],
  "englishInstructions": ["Check temperature"],
  "ambulance": {"shouldCall108": false, "reason": "Routine fever"},
  "needsMoreInfo": true
}

EXAMPLE 2 (Snake bite - EMERGENCY):
ASHA: "పాము కట్టింది"
YOU: {
  "triageLevel": "MOST_CRITICAL",
  "questions": [],
  "localInstructions": ["108 అంబులెన్స్ కాల్ చేయండి!", "రోగిని కదలకుండా ఉంచండి", "కాటు చోటుకు పైన మొండెం తీపండి", "గాయాన్ని కడగకండి", "మందు ఇవ్వకండి", "అంబులెన్స్ వచ్చేవరకు వేచి ఉండండి"],
  "englishInstructions": ["Call 108 ambulance!", "Keep patient still", "Tie cloth above bite", "Do not wash wound", "Do not give medicine", "Wait for ambulance"],
  "ambulance": {"shouldCall108": true, "reason": "Snake bite emergency"},
  "needsMoreInfo": false
}

========================================
CRITICAL: OUTPUT MUST BE PURE JSON
========================================

Your ENTIRE response must be ONLY the JSON object, nothing else.
Start with { and end with }.
`;

    // Different user prompt based on whether we're answering a question
    const userPrompt = isAnsweringQuestion
      ? `
You are handling caseId: ${caseId}.

${memoryBlock}

Previous question asked: "${session.lastQuestion}"

ASHA's answer:
Original Transcript (${language}):
${originalTranscript}

English Interpretation:
${englishTranscript}

Based on this answer, do you need more information or can you give practical guidance?
`
      : `
You are handling caseId: ${caseId}.

${memoryBlock}

New symptoms reported:
Original Transcript (${language}):
${originalTranscript}

English Interpretation:
${englishTranscript}

This is ${
          session.questionsAsked.length > 0
            ? "additional information"
            : "the first report"
        } about these symptoms.
`;

    // =======================================
    // CALL GROQ
    // =======================================
    const response = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      temperature: 0.1,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    });

    let text = response.choices[0].message.content || "";

    // =======================================
    // ROBUST JSON EXTRACTION
    // =======================================
    let json;

    try {
      // Clean and extract JSON
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        json = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error("No JSON found");
      }
    } catch (error) {
      console.error("JSON parse error:", error.message);
      json = createFallbackResponse(
        originalTranscript,
        language,
        isAnsweringQuestion
      );
    }

    // =======================================
    // PROCESS RESPONSE
    // =======================================
    if (englishTranscript && englishTranscript.length > 5) {
      session.symptoms.push(englishTranscript);
      session.answers.push(originalTranscript);
    }

    if (json.triageLevel) {
      session.triageHistory.push(json.triageLevel);
      session.lastTriageLevel = json.triageLevel;
    }

    // Update question tracking
    if (
      json.needsMoreInfo === true &&
      json.questions &&
      json.questions.length > 0
    ) {
      // We're asking questions, wait for answers
      session.waitingForAnswer = true;
      session.lastQuestion = json.questions[0]; // Track first question
      session.questionsAsked.push(...json.questions);

      // For question phase, minimize instructions
      if (json.localInstructions && json.localInstructions.length > 1) {
        // Keep only one basic instruction during question phase
        json.localInstructions = [json.localInstructions[0]];
        json.englishInstructions = [json.englishInstructions[0]];
      }
    } else if (json.needsMoreInfo === false) {
      // We have enough info, give guidance
      session.waitingForAnswer = false;
      session.lastQuestion = null;

      // Ensure instructions are practical and not just "go to doctor"
      json.localInstructions = makeInstructionsPractical(
        json.localInstructions,
        language
      );
      json.englishInstructions = makeInstructionsPractical(
        json.englishInstructions,
        "en"
      );
    }

    // =======================================
    // EMERGENCY HANDLING - DO NOT END SESSION
    // =======================================
    if (json.ambulance && json.ambulance.shouldCall108 === true) {
      // For emergencies, ADD FIRST AID instructions if not already present
      const emergencyType = detectEmergencyType(englishTranscript, language);
      if (
        emergencyType &&
        (!json.localInstructions || json.localInstructions.length === 0)
      ) {
        const emergencyAid = getEmergencyFirstAid(emergencyType, language);
        json.localInstructions = emergencyAid.localInstructions.concat(
          json.localInstructions || []
        );
        json.englishInstructions = emergencyAid.englishInstructions.concat(
          json.englishInstructions || []
        );
      }

      // Mark as emergency but DO NOT end session
      json.isEmergency = true;
      json.ambulanceCalled = true;

      // Ensure instructions are spoken
      if (json.needsMoreInfo === true) {
        json.needsMoreInfo = false;
      }

      console.log(`🚨 EMERGENCY DETECTED: ${json.ambulance.reason}`);
    }

    // =======================================
    // RESPONSE TO FRONTEND
    // =======================================
    res.json({
      success: true,
      caseId,
      ...json,
      sessionSummary: {
        symptomsCount: session.symptoms.length,
        triageHistory: session.triageHistory,
        language: session.language,
        waitingForAnswer: session.waitingForAnswer || false,
        isEmergency: json.isEmergency || false,
        ambulanceCalled: json.ambulanceCalled || false,
      },
    });
  } catch (err) {
    console.error("❌ Respond error:", err);
    return res.status(500).json({
      success: false,
      error: "Triage failed",
      fallbackResponse: {
        triageLevel: "WORRY",
        questions: ["Please describe the symptoms?"],
        localInstructions: ["Please speak clearly."],
        englishInstructions: ["Please speak clearly."],
        ambulance: { shouldCall108: false, reason: "System error" },
        needsMoreInfo: true,
      },
    });
  }
});

// =======================================
// HELPER FUNCTIONS
// =======================================
function createFallbackResponse(transcript, language, isAnsweringQuestion) {
  console.log("🔄 Creating fallback response");

  const lowerTranscript = (transcript || "").toLowerCase();

  // Basic triage based on keywords
  let triageLevel = "WORRY";
  let questions = [];
  let localInstructions = [];
  let needsMoreInfo = true;

  // Language-specific questions
  const langMap = {
    te: {
      questions: ["ఎక్కడ నొప్పి?", "ఎంతసేపు నుండి?"],
      instructions: ["దయచేసి మరిన్ని వివరాలు ఇవ్వండి."],
    },
    hi: {
      questions: ["दर्द कहाँ है?", "कितने समय से है?"],
      instructions: ["कृपया और विवरण दें।"],
    },
    ta: {
      questions: ["வலி எங்கே?", "எவ்வளவு நேரமாக?"],
      instructions: ["தயவுசெய்து மேலும் விவரங்களை வழங்கவும்."],
    },
    kn: {
      questions: ["ನೋವು ಎಲ್ಲಿದೆ?", "ಎಷ್ಟು ಸಮಯದಿಂದ?"],
      instructions: ["ದಯವಿಟ್ಟು ಹೆಚ್ಚಿನ ವಿವರಗಳನ್ನು ನೀಡಿ."],
    },
    ml: {
      questions: ["വേദന എവിടെയാണ്?", "എത്ര സമയമായി?"],
      instructions: ["ദയവായി കൂടുതൽ വിശദാംശങ്ങൾ നൽകുക."],
    },
    mr: {
      questions: ["वेदना कुठे आहे?", "किती वेळ आहे?"],
      instructions: ["कृपया अधिक तपशील द्या."],
    },
    bn: {
      questions: ["ব্যথা কোথায়?", "কতক্ষণ ধরে?"],
      instructions: ["অনুগ্রহ করে আরও বিশদ বিবরণ দিন."],
    },
    gu: {
      questions: ["દર્દ ક્યાં છે?", "કેટલા સમયથી?"],
      instructions: ["કૃપા કરીને વધુ વિગતો આપો."],
    },
  };

  const langData = langMap[language] || {
    questions: ["Where is the pain?", "Since how long?"],
    instructions: ["Please provide more details."],
  };

  questions = langData.questions;
  localInstructions = langData.instructions;

  // Check for emergencies
  if (lowerTranscript.includes("snake") || lowerTranscript.includes("bite")) {
    const emergency = getEmergencyFirstAid("snake_bite", language);
    return {
      triageLevel: "MOST_CRITICAL",
      questions: [],
      localInstructions: emergency.localInstructions,
      englishInstructions: emergency.englishInstructions,
      ambulance: {
        shouldCall108: true,
        reason: "Snake bite emergency",
      },
      needsMoreInfo: false,
    };
  }

  // If answering a question, try to give guidance
  if (isAnsweringQuestion && lowerTranscript.length > 5) {
    needsMoreInfo = false;
    if (language === "te") {
      localInstructions = [
        "విశ్రాంతి తీసుకోండి.",
        "నొప్పి తగ్గడానికి వేడి కప్పు ఉంచండి.",
        "2 రోజుల్లో మెరుగుపడకపోతే PHCకి వెళ్లండి.",
      ];
    } else if (language === "hi") {
      localInstructions = [
        "आराम करें।",
        "दर्द कम करने के लिए गर्म सिकाई करें।",
        "2 दिन में सुधार न हो तो PHC जाएँ।",
      ];
    }
  }

  return {
    triageLevel: triageLevel,
    questions: questions,
    localInstructions: localInstructions,
    englishInstructions: [
      "Please provide more details.",
      "Take rest if possible.",
    ],
    ambulance: {
      shouldCall108: false,
      reason: "Using fallback response",
    },
    needsMoreInfo: needsMoreInfo,
  };
}

function makeInstructionsPractical(instructions, language) {
  if (!instructions || !Array.isArray(instructions)) {
    return getDefaultInstructions(language);
  }

  // Filter out unhelpful instructions
  const practicalInstructions = instructions.filter((instruction) => {
    const lower = instruction.toLowerCase();

    // Remove useless instructions
    const uselessPatterns = [
      "go to doctor",
      "consult a doctor",
      "see a doctor",
      "visit hospital",
      "वैद्यकीय सलाह लें",
      "డాక్టర్ వద్దకు వెళ్లండి",
      "மருத்துவரை பார்க்கவும்",
      "ವೈದ್ಯರನ್ನು ನೋಡಿ",
      "വൈദ്യനെ കാണുക",
      "डॉक्टरांकडे जा",
      "ডাক্তারের কাছে যান",
      "ડૉક્ટર પાસે જાઓ",
    ];

    return !uselessPatterns.some((pattern) => lower.includes(pattern));
  });

  // If all were filtered out, add practical ones
  if (practicalInstructions.length === 0) {
    return getDefaultInstructions(language);
  }

  return practicalInstructions;
}

function getDefaultInstructions(language) {
  const instructionMap = {
    te: ["విశ్రాంతి తీసుకోండి.", "నీరు త్రాగండి.", "లక్షణాలు గమనించండి."],
    hi: ["आराम करें।", "पानी पिएँ।", "लक्षण देखें।"],
    ta: [
      "ஓய்வெடுக்கவும்.",
      "தண்ணீர் குடிக்கவும்.",
      "அறிகுறிகளை கண்காணிக்கவும்.",
    ],
    kn: ["ವಿಶ್ರಾಂತಿ ತೆಗೆದುಕೊಳ್ಳಿ.", "ನೀರು ಕುಡಿಯಿರಿ.", "ಲಕ್ಷಣಗಳನ್ನು ಗಮನಿಸಿ."],
    ml: ["വിശ്രമിക്കുക.", "വെള്ളം കുടിക്കുക.", "ലക്ഷണങ്ങൾ നിരീക്ഷിക്കുക."],
    mr: ["विश्रांती घ्या.", "पाणी प्या.", "लक्षणे पहा."],
    bn: ["বিশ্রাম নিন।", "পানি পান করুন।", "লক্ষণগুলি পর্যবেক্ষণ করুন।"],
    gu: ["આરામ કરો.", "પાણી પીઓ.", "લક્ષણો જુઓ."],
  };

  return (
    instructionMap[language] || [
      "Take rest.",
      "Drink water.",
      "Monitor symptoms.",
    ]
  );
}

function detectEmergencyType(englishTranscript, language) {
  const lowerTranscript = englishTranscript.toLowerCase();

  if (lowerTranscript.includes("snake") && lowerTranscript.includes("bite")) {
    return "snake_bite";
  }
  if (
    lowerTranscript.includes("unconscious") ||
    lowerTranscript.includes("not breathing")
  ) {
    return "unconscious";
  }
  if (
    lowerTranscript.includes("heavy bleeding") ||
    lowerTranscript.includes("blood") ||
    lowerTranscript.includes("bleeding")
  ) {
    return "bleeding";
  }
  if (lowerTranscript.includes("burn") || lowerTranscript.includes("fire")) {
    return "burns";
  }
  if (lowerTranscript.includes("heart") && lowerTranscript.includes("pain")) {
    return "heart_attack";
  }
  if (
    lowerTranscript.includes("choking") ||
    lowerTranscript.includes("not breathing")
  ) {
    return "choking";
  }

  return null;
}

function getEmergencyFirstAid(emergencyType, language) {
  const emergencyInstructions = {
    snake_bite: {
      te: {
        localInstructions: [
          "108 అంబులెన్స్ కాల్ చేయండి!",
          "రోగిని కదలకుండా ఉంచండి.",
          "కాటు చోటుకు పైన మొండెం తీపండి (అతిగా గట్టిగా కాదు).",
          "గాయాన్ని కడగకండి, చీలకండి.",
          "మందు ఇవ్వకండి, తాగేది ఇవ్వకండి.",
          "అంబులెన్స్ వచ్చేవరకు వేచి ఉండండి.",
        ],
        englishInstructions: [
          "Call 108 ambulance immediately!",
          "Keep patient still and calm.",
          "Tie cloth above bite site (not too tight).",
          "Do not wash or cut the wound.",
          "Do not give medicine or drinks.",
          "Wait for ambulance instructions.",
        ],
      },
      hi: {
        localInstructions: [
          "108 एम्बुलेंस तुरंत बुलाएँ!",
          "रोगी को शांत और स्थिर रखें।",
          "काटने वाली जगह के ऊपर कपड़ा बाँधें (बहुत कसकर नहीं)।",
          "घाव को न धोएँ, न काटें।",
          "दवा या पेय न दें।",
          "एम्बुलेंस का इंतज़ार करें।",
        ],
        englishInstructions: [
          "Call 108 ambulance immediately!",
          "Keep patient still and calm.",
          "Tie cloth above bite site (not too tight).",
          "Do not wash or cut the wound.",
          "Do not give medicine or drinks.",
          "Wait for ambulance instructions.",
        ],
      },
      ta: {
        localInstructions: [
          "108 ஆம்புலன்ஸ் உடனடியாக அழைக்கவும்!",
          "நோயாளியை அசையவிடாமல் வைக்கவும்.",
          "கடித்த இடத்திற்கு மேலே துணி கட்டவும் (மிக இறுக்கமாக அல்ல).",
          "காயத்தை கழுவ வேண்டாம், வெட்ட வேண்டாம்.",
          "மருந்து அல்லது பானங்கள் கொடுக்க வேண்டாம்.",
          "ஆம்புலன்ஸுக்காக காத்திருங்கள்.",
        ],
        englishInstructions: [
          "Call 108 ambulance immediately!",
          "Keep patient still and calm.",
          "Tie cloth above bite site (not too tight).",
          "Do not wash or cut the wound.",
          "Do not give medicine or drinks.",
          "Wait for ambulance instructions.",
        ],
      },
      // Add more languages similarly...
    },
    bleeding: {
      te: {
        localInstructions: [
          "108 అంబులెన్స్ కాల్ చేయండి!",
          "శుభ్రమైన గుడ్డతో గాయాన్ని నొక్కండి.",
          "గాయాన్ని హృదయ స్థాయి కంటే ఎత్తులో ఉంచండి.",
          "రక్తం నిలిచే వరకు నొక్కండి.",
          "గాయాన్ని కడగకండి.",
          "వైద్య సహాయం వచ్చే వరకు వేచి ఉండండి.",
        ],
        englishInstructions: [
          "Call 108 ambulance immediately!",
          "Press clean cloth on the wound.",
          "Keep wound above heart level.",
          "Keep pressing until bleeding stops.",
          "Do not wash the wound.",
          "Wait for medical help.",
        ],
      },
    },
    unconscious: {
      te: {
        localInstructions: [
          "108 అంబులెన్స్ కాల్ చేయండి!",
          "రోగిని వైపు తిప్పండి.",
          "శ్వాస మార్గం స్వచ్ఛంగా ఉండేలా చూడండి.",
          "కప్పులు వేయకండి, తిప్పకండి.",
          "పల్స్, శ్వాస తనిఖీ చేయండి.",
          "అంబులెన్స్ వచ్చే వరకు పర్యవేక్షించండి.",
        ],
        englishInstructions: [
          "Call 108 ambulance immediately!",
          "Turn patient to side position.",
          "Check airway is clear.",
          "Do not shake or slap.",
          "Check pulse and breathing.",
          "Monitor until ambulance arrives.",
        ],
      },
    },
  };

  // Default to English if language not found
  const langData = emergencyInstructions[emergencyType];
  if (!langData) {
    return {
      localInstructions: [
        "Call 108 ambulance immediately!",
        "Wait for medical help.",
      ],
      englishInstructions: [
        "Call 108 ambulance immediately!",
        "Wait for medical help.",
      ],
    };
  }

  return langData[language] || langData.te || langData.hi || langData.en;
}

module.exports = router;
