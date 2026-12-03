# Frontend Security Controls

## Implemented in this frontend

- Same-origin reverse proxy for /api/v1; browser code never receives the private backend origin.
- Backend session cookie remains HttpOnly; no JavaScript reads or stores the session token.
- Session-bound CSRF token retrieved from the backend and held only in memory.
- The API client rejects non-local API paths and never forwards authorization tokens to third-party domains.
- Provider keys, database credentials and OAuth client secrets are not placed in frontend environment variables.
- Temporary conversation state is React memory only and is never persisted to browser storage.
- External article links are accepted only when they use HTTPS and open with noopener/noreferrer.
- Per-request nonce Content Security Policy and additional browser security headers.
- Live microphone capture starts only after an explicit user action; a stop control remains available.
- Browser speech-recognition support and permissions are checked at runtime; text remains available as fallback.
- Voice output uses the authenticated same-origin speech endpoint; returned audio is no-store and its object URL is revoked after playback or stop.
- Live chat and speech requests use same-origin credentials and CSRF protection for state-changing requests.

## Voice data-flow and limitations

1. The browser's Web Speech recognition API processes microphone input. Depending on browser and configuration, recognition may use a remote browser speech service; this application cannot guarantee local-only recognition.
2. Only recognized transcript text is sent to the JARVIS backend. The frontend does not record or upload microphone audio files.
3. The backend sends AI prompts to the configured Groq text model. The backend sends assistant reply text to Groq Orpheus to generate voice audio.
4. JARVIS does not write raw microphone audio or chat transcript to its database. Current chat/history exists in React memory and disappears on refresh or sign-out.
5. Groq receives text and text-to-speech requests when those features are used. Users should review their provider terms and privacy policy before use.

## Not a substitute for

- Backend authentication/authorization and per-user ownership checks.
- HTTPS and correct domain/cookie configuration in production.
- Real Google OAuth, database, microphone and live voice end-to-end tests.
- Ongoing dependency vulnerability monitoring, penetration testing, backup and incident response.
- A complete account export/deletion process or formal privacy-policy/legal review.

No frontend can be guaranteed 100% secure. Security is layered, tested and maintained over time.
