
# BhashaLearn AI — SIH26042 — V2 Hackathon Edition

**AI-Powered Vernacular Pedagogy and Real-Time Translation Tool for Mother Tongue-Based Primary Education**

BhashaLearn AI is a polished hackathon prototype that demonstrates an end-to-end multilingual learning loop:

> **Teach → Translate → Simplify → Listen → Practice → Ask → Measure**

## What is new in V2?

- ✨ Premium education dashboard
- 👩‍🏫 Teacher / Student / Parent viewing modes
- 🎤 Real-time browser speech capture
- 🌐 8 Indian languages
- 🔊 Vernacular text-to-speech
- 🧠 AI Tutor
- 📝 AI lesson pack generator
- ❓ AI quiz generator
- 🗺️ Curriculum concept map
- 📊 Teacher classroom insights
- 🎯 Student mastery + recommendations
- 🏆 Streaks, points and badges
- 💡 AI next-step recommendations
- 🛡️ Child-safe / privacy-first product messaging
- 🌙 Dark mode
- 👁️ Focus/accessibility mode
- 📱 Responsive mobile UI
- 📦 PWA shell for installable/offline-friendly experience
- 📈 Impact Center for judge presentation
- 🖨️ Print/export flows
- 🐳 Docker support
- 🔌 Optional OpenAI-compatible AI provider
- 📴 Deterministic demo mode with no API key required

## Run in VS Code

### Backend
```bash
cd backend
python -m venv .venv

# Windows PowerShell
.venv\Scripts\Activate.ps1

# If PowerShell blocks scripts, use:
.venv\Scripts\activate.bat

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Frontend
Open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open:
`http://localhost:5173`

Backend docs:
`http://localhost:8000/docs`

## Optional real AI

Copy `backend/.env.example` to `backend/.env`.

```env
AI_PROVIDER=openai_compatible
AI_API_KEY=YOUR_KEY
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini
```

Without this configuration the application still runs in demo mode.

## Best judge demo

1. Overview
2. Live Classroom
3. Say/type:
   `Water changes into vapor when heated.`
4. Select Telugu
5. Translate + simplify
6. Play voice
7. Show Visual cue
8. Generate quiz
9. Ask AI Tutor:
   `Why does water evaporate?`
10. Show Lesson Studio
11. Show Classroom Insights
12. Finish at Impact Center

## Important browser note

SpeechRecognition availability varies by browser. Chrome/Chromium is recommended for the live microphone demo. If microphone support is unavailable, simply type the sentence.

## Production roadmap

The current package is a hackathon prototype. For production deployment, add:
- real school authentication
- role-based permissions
- consent/parental controls
- PostgreSQL
- Redis
- curriculum RAG
- production Indian-language ASR/translation
- model evaluation by language
- human review
- audit logs
- rate limiting
- secure storage
- monitoring
- on-device/low-bandwidth models

## Project documents

- `docs/HACKATHON_PITCH.md`
- `docs/DEMO_SCRIPT.md`
- `docs/TECHNICAL_ARCHITECTURE.md`
- `docs/FEATURE_MATRIX.md`
