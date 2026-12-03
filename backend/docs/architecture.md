# JARVIS Backend Architecture

Part 1 provides the verified Express/TypeScript/Prisma foundation. Part 2 adds Google OpenID Connect authentication, opaque server-side sessions, CSRF checks, user-scoped personal APIs, weather/news/market providers and assistant orchestration.

## Product services

- Weather: Open-Meteo geocoding/current conditions/forecast; attribution, retrieval time and short cache.
- News: Google News RSS topic search; publisher links and available publication times; best-effort feed.
- Markets: Alpha Vantage daily individual-stock history; quote status is explicitly previous close/end-of-day; no invented NIFTY/SENSEX values.
- AI: configurable OpenAI-compatible chat-completions provider; disabled until a server-side key/model is configured.
- Assistant: authenticated coordinator handles explicit reminders, explicit memory saves, weather, news, stock lookups and general AI.
- Memory: explicit user-approved records only.
- Reminders: date-only or exact-time entries with timezone handling.
- Authentication: verified Google OIDC, nonce/state/PKCE, opaque hashed sessions, revocation and CSRF.

## Provider constraints

Open-Meteo's free API is non-commercial; verify current terms before commercial deployment. Google News RSS is best-effort. Alpha Vantage free access is limited and daily quotes are end-of-day, not live. Local quota cap and caching reduce API usage. It does not provide verified index quotes.

## Privacy and security

No local computer/file/browser access or trade execution. No full chat history storage. External keys stay server-side. Private data queries must scope by authenticated server-derived user ID. Security is ongoing, not a guarantee of absolute safety.
