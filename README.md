# JARVIS

JARVIS is a personal AI intelligence assistant for weather, news, market information, user-approved memories and reminders.

## Repository layout

- `backend/` — Express 5, TypeScript, Prisma 7 and PostgreSQL API.
- `frontend/` — Next.js App Router website, dashboard, text chat, push-to-talk voice and account pages.
- `.github/workflows/` — backend and frontend CI.

## Frontend

The website uses a dark charcoal interface with warm amber LED ambience. Blue is reserved for the live voice orb/waveform. Conversations are temporary browser memory only. The browser accesses Express through the same-origin `/api/v1` rewrite; the private backend origin is configured server-side.

## Install

Node.js 24+ is required.

```powershell
npm install
```

## Development

Run the backend and frontend in separate terminals:

```powershell
npm run dev:backend
npm run dev:frontend
```

## Verification

```powershell
npm run typecheck
npm test
npm run build
```

## Google OAuth local configuration

Set `APP_ORIGIN=http://localhost:3000` and `CORS_ORIGIN=http://localhost:3000` in `backend/.env`.

Set `GOOGLE_CALLBACK_URL=http://localhost:3000/api/v1/auth/google/callback` in `backend/.env`, and register that exact redirect URI in Google Cloud Console. The callback must travel through the Next.js same-origin API rewrite so the backend's HttpOnly session cookie is scoped to the website origin.

Set `BACKEND_API_INTERNAL_URL=http://localhost:4000` in `frontend/.env.local`. This is a server-only variable; never add a `NEXT_PUBLIC_` prefix.

Read `backend/docs/manual-setup.md` and `frontend/README.md` before configuring external services.

Never commit real environment files, credentials, database URLs, session secrets, user data or backups.
