# JARVIS Frontend

Next.js App Router website for the JARVIS personal assistant. The Express API remains in ../backend.

## Design

- Dark charcoal interface with warm amber LED ambience falling from above.
- Electric blue is reserved for the live voice orb/waveform.
- Dashboard-first, with a central assistant composer and real data summaries.
- Hands-free Live Mode: deliberate activation, continuous browser speech recognition, automatic phrase submission, Groq Orpheus speech replies, and an explicit end-session control.
- Temporary conversations live only in React memory and disappear on refresh, tab close or logout.
- No fake metrics, sample quotes, fake reviews or placeholder content represented as real data.

## Requirements

Node.js 24+.

## Local setup

1. Run npm install from the repository root.
2. Copy frontend/.env.example to frontend/.env.local.
3. Set BACKEND_API_INTERNAL_URL=http://localhost:4000 in frontend/.env.local.
4. In backend/.env set APP_ORIGIN=http://localhost:3000 and CORS_ORIGIN=http://localhost:3000.
5. Set GOOGLE_CALLBACK_URL=http://localhost:3000/api/v1/auth/google/callback in backend/.env.
6. Register that exact URI in Google Cloud Console.
7. Start backend and frontend separately with npm run dev:backend and npm run dev:frontend.

Next.js rewrites browser requests under /api/v1 to the private Express origin. Browser code never sees the backend host or its credentials. The Google callback must pass through this same-origin proxy for the HttpOnly cookie to belong to the website host.

## Commands

- npm run dev:frontend
- npm run typecheck:frontend
- npm run test:frontend
- npm run build:frontend

## Voice behavior and privacy

- The user must activate Live Mode; microphone capture is never started automatically on page load.
- In supported browsers, speech recognition runs continuously. A short silence after a final phrase triggers the assistant request; the user does not press Send.
- JARVIS stops recognition while generating and playing its reply, then resumes listening. This is turn-taking, not full-duplex interruption; the user cannot barge in over JARVIS speech in this version.
- Speech recognition uses the browser Web Speech API. Some browsers may send audio to their own remote recognition service; this is not guaranteed to be local processing.
- Recognized text is sent to the authenticated JARVIS backend. Assistant text and speech synthesis are sent to the configured Groq services.
- JARVIS does not persist raw microphone audio or conversation transcript in its database. Transcript and context stay in the active tab's React memory and are cleared on refresh or sign-out.
- Voice playback respects the saved voice preference. If browser recognition or voice generation is unavailable, text chat remains available.

## Security controls

- Express remains authoritative for authentication, authorization and user ownership.
- Session cookie is HttpOnly; frontend JavaScript never reads it.
- Mutating requests retrieve a session-bound CSRF token and hold it in memory.
- Backend origin and provider keys are server-only.
- Chat is not persisted in localStorage, sessionStorage, cookies or the database.
- A nonce-based Content Security Policy and additional browser headers are set.
- Microphone activation requires an explicit user action; stop control is always available.
- The speech generation endpoint is authenticated, CSRF-protected, rate-limited and returns private no-store WAV audio.

These measures reduce common attack surfaces but do not guarantee absolute security. Production still requires HTTPS, real OAuth/database tests, security review and ongoing dependency maintenance.
