Vaani-Medic 🚑 | Voice-Based Emergency Triage Assistant

A multilingual voice triage system built for ASHA workers handling medical emergencies in rural India.
The agent listens to the ASHA worker’s voice, understands symptoms in any Indian language, runs safety-focused triage, and speaks back clear emergency instructions using Murf Falcon TTS, including when to call 108 ambulance.

Created for the Murf Voice Agent Hackathon.

🎯 Problem

ASHA workers face emergencies without senior medical support:

No time to type symptoms into apps

Hard to describe medical details in English

No real-time decision support

Rural areas → low awareness of danger signs

Critical time lost before reaching the PHC

💡 Solution

A hands-free voice agent that acts like a Senior Doctor:

ASHA speaks symptoms in any language

System transcribes speech (ASR)

Translates to English meaning

Runs medical triage logic with safety rules

Speaks the correct instructions using Murf Falcon TTS

The agent decides:

Home care

Refer to PHC

Hospital referral

108 ambulance required now

And responds in simple local language so the ASHA can follow easily.

🚑 Emergency Design

We designed a strict triage protocol:

Danger signs detection

Limited questions

No drug prescriptions

108 priority behaviour

Safe first-aid only

Example danger triggers:

Snake bite

Unconscious

Heavy bleeding in pregnancy

Chest pain + breathing difficulty

Child not responding

🛠️ Tech Stack
Layer Technology
TTS Murf Falcon API
ASR Groq Whisper / Deepgram fallback
LLM Groq Llama-3.3-70B
Translation Google Translate
Backend Node.js + Express
Memory Session-based case memory
Frontend HTML, CSS, JS
Database MongoDB Atlas (optional)
🔗 Pipeline Architecture

Voice → Triage → Voice

User Speech
↓
Microphone Capture
↓
/api/asr
↓
Detected Language + Transcript
↓
/api/translate
↓
English Meaning
↓
/api/respond
↓
Medical Triage JSON + Decision
↓
/api/tts
↓
Voice Output (Murf Falcon)

🎙️ Why Murf Falcon

We selected Murf Falcon because:

Medical instructions need calm, clear, human voice

Multilingual accents understandable in rural India

Fast generation for real-time emergencies

Reliable streaming API

Zero robotic tone → builds trust during crisis

Works on low bandwidth networks

Safety-oriented output for vulnerable users

“Built using Murf Falcon”

💬 Features

Multi-language voice understanding

Code-mixed speech support (Hindi + Telugu + English etc.)

Local instructions (Telugu, Hindi, Marathi…)

Immediate 108 ambulance trigger

Short, clear decision questions

Safe first-aid suggestions

Session memory across turns

Voice output using Murf Falcon

🧠 Case Memory

Each case tracks:

Symptoms answers

Previous triage levels

Questions asked

Last decision

Language detected

This helps the model continue the conversation like a real doctor.

🚀 How to Run Locally

1. Clone the repo
   git clone https://github.com/YOUR_USERNAME/vaani-medic.git
   cd vaani-medic

2. Backend Setup
   cd backend
   npm install

Then create .env:

GROQ_API_KEY=xxxxx
DEEPGRAM_API_KEY=xxxxx
GOOGLE_TRANSLATE_KEY=xxxxx
MURF_API_KEY=xxxxx

Run server:

npm start

Backend runs at:
http://localhost:5000

3. Frontend

Open frontend/index.html in browser
or use Live Server.

⚠️ Safety

This is not a doctor.
It gives triage-level suggestions only:

Check breathing

Side recovery position

ORS for dehydration

Call 108 for danger signs

No medication dose, no diagnosis.

👥 Team

Team Members:

Vakkalagadda Bhargava Chandra

LinkedIn Post: (https://www.linkedin.com/posts/bhargava-chandra-vakkalagadda-5b9b36336_voiceagent-murfai-techfest-ugcPost-7402766200419581952-xZwD?utm_source=share&utm_medium=member_desktop&rcm=ACoAAFSHgt0B__PYHthHkperf8gW3DTgHQAUmdk)
