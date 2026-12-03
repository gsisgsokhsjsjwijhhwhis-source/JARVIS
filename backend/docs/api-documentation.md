# JARVIS API Contract

Base path: /api/v1. All domain APIs use JSON and common data/meta and error envelopes unless noted.

## Health
- GET /health — process liveness.
- GET /health/ready — database connectivity readiness.

## Authentication
- GET /auth/google — begin Google OIDC.
- GET /auth/google/callback — verify provider response and issue session.
- GET /auth/me — current-user profile.
- GET /auth/csrf — return a session-bound CSRF token in JSON for the authenticated browser.
- POST /auth/logout — revoke current session; requires X-CSRF-Token.

## Assistant
- POST /assistant/chat — authenticated text request; requires CSRF token. JSON body contains `message` (1–4000 characters) and optional `history` (up to 10 prior user/assistant turns, each with content up to 2000 characters). History is sent in the request only and is not persisted by the backend. Handles explicit reminder creation, explicit memory save, weather, news, stock lookup and configured general AI provider.
- POST /assistant/speech — authenticated speech synthesis; requires CSRF token. JSON body contains `text` (1–3000 characters). Returns WAV audio with private no-store caching. The backend uses server-side Groq API keys and Orpheus TTS; the browser never receives a provider key. The speech endpoint is separately rate-limited.

## Weather
- GET /weather/current?location=Bengaluru — current conditions; if location omitted, user's preferred location is used.
- GET /weather/forecast?location=Bengaluru&days=2 — forecast for 1–7 days.
- Includes Open-Meteo attribution and retrieval timestamp.

## News
- GET /news?topic=technology&limit=10 — Google News RSS topic search; publisher links and available publication timestamps.

## Markets
- GET /markets/overview — daily quote status for up to three items in the user's watchlist.
- GET /markets/stocks/RELIANCE?exchange=BSE — latest available end-of-day quote.
- Values are previous-close/EOD, never real-time. The configured free provider does not supply verified NIFTY/SENSEX index values.

## Personal data
- GET/POST /memories; PATCH/DELETE /memories/:id — create requires explicitApproval=true.
- GET/POST /reminders; PATCH/DELETE /reminders/:id — exactly one of dueAt (ISO timestamp with offset) or dueDate (YYYY-MM-DD).
- GET/POST/DELETE /watchlist — user-scoped stock watchlist.
- GET/PATCH /settings — timezone and preferred city.
- GET/PUT/DELETE /preferences/:key — bounded user preference data.

All private endpoints require authentication; every private database operation uses the server-derived user ID. Mutating cookie-authenticated requests require X-CSRF-Token. The CSRF token is retrieved from GET /auth/csrf and kept in frontend memory, not exposed through a readable cookie. Provider secrets remain on the server.
