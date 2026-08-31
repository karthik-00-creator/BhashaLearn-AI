
# Technical Architecture — V2

## Frontend
React + Vite, responsive dashboard UI.

### Core modules
- Overview / learner home
- Live Classroom
- Lesson Studio
- AI Tutor
- Curriculum Map
- Classroom Insights
- Student Progress
- Impact Center
- Dark mode
- Focus mode
- PWA service worker

### Browser intelligence
- SpeechRecognition for teacher input
- SpeechSynthesis for vernacular playback
- Print-to-PDF export for lesson/impact sheets

## Backend
FastAPI REST API.

### Endpoints
- `GET /api/health`
- `GET /api/feature-flags`
- `GET /api/impact`
- `POST /api/translate`
- `POST /api/quiz`
- `POST /api/tutor`
- `POST /api/lesson`
- `POST /api/recommendations`

## AI abstraction
`backend/app/services/ai_service.py`

The provider adapter supports an OpenAI-compatible endpoint through environment variables. The deterministic demo engine remains available so judges can run the project without external credentials.

## Production architecture roadmap

```text
Web / Android PWA
       |
   API Gateway
       |
   FastAPI services
       |
  +----+---------+------------------+
  |              |                  |
Auth          AI Orchestrator    Analytics
  |              |                  |
PostgreSQL   +---+---+          Event store
             |       |
           ASR     Translation
             |
         LLM / RAG
             |
       Curriculum Vector DB
```

## Production-grade additions
- Role-based access control
- Consent and parental controls
- Data minimization + configurable retention
- PostgreSQL
- Redis
- Object storage
- Vector database
- Curriculum ingestion pipeline
- Indian-language ASR / translation evaluation
- Human teacher moderation
- Content safety classifier
- Rate limiting
- Audit logs
- Monitoring
- Offline model packaging
- Low-bandwidth sync
