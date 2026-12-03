# JARVIS Backend Manual Setup

1. Install Node.js 24+ and npm.
2. From repository root run npm install.
3. Copy backend/.env.example to backend/.env.
4. Create a Neon PostgreSQL project and put the pooled runtime URL in DATABASE_URL and direct migration URL in DIRECT_URL.
5. Create a Google Cloud OAuth client. Register this exact local redirect URI: http://localhost:3000/api/v1/auth/google/callback. Use only openid, email and profile scopes.
6. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and a random SESSION_SECRET of at least 32 bytes in backend/.env.
7. Set APP_ORIGIN=http://localhost:3000 and CORS_ORIGIN=http://localhost:3000.
8. Run npm run db:validate and npm run db:generate. Review migration output, then run npm run db:migrate:dev against a development database only.
9. Run npm run dev:backend and npm run dev:frontend in separate terminals.

## Same-origin browser integration

The browser must access Express through the Next.js rewrite under /api/v1. Set BACKEND_API_INTERNAL_URL=http://localhost:4000 in frontend/.env.local. Do not call port 4000 directly from browser JavaScript.

The Google callback URL must be the frontend URL, not the Express port, so the session cookie set by Express is returned through the frontend origin:
http://localhost:3000/api/v1/auth/google/callback

Register exactly the same value in Google Cloud Console and backend/.env as GOOGLE_CALLBACK_URL. In production, use the exact HTTPS frontend origin.

- The jarvis_session cookie is HttpOnly and must never be read by JavaScript.
- After Google login, call GET /api/v1/auth/csrf through the frontend origin.
- Read data.csrfToken from the JSON response and send it as X-CSRF-Token on POST, PUT, PATCH and DELETE requests.
- Use same-origin credentials for authenticated API calls.
- Do not put the session token in localStorage or expose it to JavaScript.

Do not commit backend/.env, frontend/.env.local or provider secrets. Live Google login and database readiness require valid credentials and end-to-end testing.
