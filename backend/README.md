# JARVIS Backend

The JARVIS backend is a separate Express 5 + TypeScript service. It provides the APIs used by the Next.js frontend in ../frontend.

## Implemented modules

- Express application, strict TypeScript configuration, validated environment settings and structured error handling.
- Prisma 7 schema and PostgreSQL adapter configuration.
- Google OpenID Connect sign-in using openid, email and profile scopes.
- Server-side sessions stored as token hashes, expiration, logout and authentication middleware.
- Session-bound CSRF validation for state-changing cookie-authenticated requests.
- User-scoped CRUD for approved memories, reminders, preferences, settings and stock watchlists.
- Weather provider, news RSS provider and end-of-day stock data provider.
- Assistant request routing for explicit memory saves, reminders, weather, news, stock lookups and a configurable OpenAI-compatible model.
- Recent in-tab conversation context is sent with general AI requests; it is not stored in the database.
- Authenticated Groq Orpheus speech generation for assistant replies. Audio is generated server-side and is not persisted by JARVIS.
- Unit tests, API documentation and GitHub Actions backend CI.

## Requirements

- Node.js 24 or newer (within the package's supported engine range).
- PostgreSQL for persistent user data.
- Google OAuth client credentials for real Google sign-in.
- Optional server-side provider keys for AI, voice and market data.

## Local setup

Run commands from the repository root:

```powershell
npm install
Copy-Item backend/.env.example backend/.env
```

Configure the database and Google OAuth variables in backend/.env. For local development with the Next.js frontend on port 3000, use:

```dotenv
APP_ORIGIN=http://localhost:3000
CORS_ORIGIN=http://localhost:3000
GOOGLE_CALLBACK_URL=http://localhost:3000/api/v1/auth/google/callback
```

Register the exact same callback URL in Google Cloud Console. The callback passes through the Next.js same-origin /api/v1 rewrite so the HttpOnly session cookie belongs to the website origin.

Set `BACKEND_API_INTERNAL_URL=http://localhost:4000` in frontend/.env.local.

For database setup, review backend/docs/manual-setup.md. Then run a development migration only after confirming DATABASE_URL points to a disposable/development database:

```powershell
npm run db:validate --workspace jarvis-backend
npm run db:generate --workspace jarvis-backend
npm run db:migrate:dev --workspace jarvis-backend
```

Start both services in separate terminals:

```powershell
npm run dev:backend
npm run dev:frontend
```

## AI provider, multiple keys and voice

JARVIS supports OpenAI-compatible text models, including Groq. Configure the provider on the backend only:

```dotenv
AI_PROVIDER=openai-compatible
AI_BASE_URL=https://api.groq.com/openai/v1
AI_MODEL=openai/gpt-oss-120b
AI_API_KEYS=key_one,key_two,key_three
AI_TTS_MODEL=canopylabs/orpheus-v1-english
AI_TTS_VOICE=troy
```

Put the comma-separated list in the backend environment variable `AI_API_KEYS` (Render: jarvis-backend > Environment). Do not put keys in the frontend, browser code, GitHub, or chat messages. The backend rotates the starting key between requests and tries another configured key when a key is rejected or returns HTTP 429. If `AI_API_KEYS` is empty, the legacy `AI_API_KEY` single-key setting remains supported.

The Live Voice page uses continuous browser speech recognition to capture the user's words. Once the browser returns a final phrase, JARVIS submits it automatically and reads the answer aloud using the authenticated `POST /api/v1/assistant/speech` endpoint. Orpheus TTS accepts at most 200 characters per request, so the backend splits long responses into bounded segments before joining the WAV audio. The default English voice is Troy; choose one of the configured voice IDs in `AI_TTS_VOICE`.

Microphone capture starts only after the user activates Live Mode. JARVIS does not upload or persist microphone audio in this implementation; the browser's speech-recognition engine processes the microphone and may use a remote browser speech service depending on browser support and settings. The recognized transcript is sent to the JARVIS backend, and assistant text is sent to Groq for generation and speech synthesis. Users should review the provider privacy terms before enabling cloud-backed recognition or AI.

Use only keys belonging to you and consistent with the provider's terms and rate limits. Multiple keys do not guarantee higher quota or bypass provider limits; provider accounts may apply shared limits.

## Health and API checks

- GET /api/v1/health — process liveness.
- GET /api/v1/health/ready — database readiness.
- POST /api/v1/assistant/chat — authenticated text assistant.
- POST /api/v1/assistant/speech — authenticated WAV voice output.
- See backend/docs/api-documentation.md for all API routes.

Run verification from the repository root:

```powershell
npm run typecheck:backend
npm run test:backend
npm run build:backend
```

## Provider and data limits

- General AI chat and voice output require AI_PROVIDER, AI_MODEL and at least one AI API key.
- Groq TTS uses the Orpheus voice model; confirm current model access, quota and pricing in your provider console.
- Open-Meteo free API use is non-commercial; review current terms before commercial use.
- Google News RSS is best-effort and is not a guaranteed API service.
- The configured Alpha Vantage integration returns daily/end-of-day stock data, not live intraday prices. Its free quota is limited.
- Real Google OAuth and live PostgreSQL/provider calls require owner-supplied credentials and an end-to-end environment test.

## Security

The backend verifies Google identity server-side, never stores raw session tokens, uses HttpOnly session cookies, validates CSRF tokens and scopes private database operations to the authenticated user. Provider secrets belong in deployment secret stores; never commit them.

These controls reduce risk but do not guarantee absolute security. Production still requires HTTPS, reviewed migrations, correct cookie/origin configuration, monitoring, backups, dependency updates and ongoing security testing.
