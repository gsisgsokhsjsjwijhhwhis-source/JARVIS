# Frontend API Integration

The browser uses same-origin paths under /api/v1. next.config.ts rewrites these paths to the private Express backend origin at request time. Do not put a backend URL or API key in a NEXT_PUBLIC variable.

## Authentication

- GET /api/v1/auth/google — top-level browser navigation to begin Google OpenID Connect.
- GET /api/v1/auth/me — current authenticated user.
- GET /api/v1/auth/csrf — retrieve a session-bound CSRF token.
- POST /api/v1/auth/logout — revoke current session.

Configure GOOGLE_CALLBACK_URL in the backend and the matching Google Cloud redirect URI as:
http://localhost:3000/api/v1/auth/google/callback

For production, replace the origin with the exact HTTPS frontend origin. The callback must pass through the Next.js /api/v1 rewrite so the backend's HttpOnly cookie is scoped to the website host.

## Feature endpoints

- POST /api/v1/assistant/chat
- GET /api/v1/weather/current and GET /api/v1/weather/forecast
- GET /api/v1/news
- GET /api/v1/markets/overview and GET /api/v1/markets/stocks/:symbol
- GET/POST/PATCH/DELETE /api/v1/reminders
- GET/POST/PATCH/DELETE /api/v1/memories
- GET/POST/DELETE /api/v1/watchlist
- GET/PATCH /api/v1/settings
- GET/PUT/DELETE /api/v1/preferences/:key

Mutating calls require X-CSRF-Token. The token is fetched from the authenticated CSRF endpoint and held only in a module variable in browser memory. All API calls use same-origin credentials and no-store caching.
