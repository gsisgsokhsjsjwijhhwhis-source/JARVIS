# JARVIS Frontend Sitemap

- /login — Google sign-in.
- /dashboard — dashboard, assistant composer and live summaries.
- /assistant — temporary text chat, push-to-talk capture and spoken response.
- /weather — current conditions and forecast by city.
- /news — topic search and publisher-linked headlines.
- /markets — personal NSE/BSE watchlist and clearly labelled end-of-day quotes.
- /reminders — create, complete, update and delete reminders.
- /memories — view, explicitly approve, edit and delete saved memories.
- /settings — timezone, preferred city, temperature units and voice preference.

All pages except /login are inside the authenticated workspace layout. The backend still authorizes every API request; client-side route checks only improve navigation and are not a security boundary.
