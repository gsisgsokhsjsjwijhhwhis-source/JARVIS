# JARVIS Database Design

Database: PostgreSQL. ORM: Prisma 7. Models: User, Account, Session, Memory, Reminder, Preference, StockWatchlist and Settings.

## Ownership

Every private entity has a userId foreign key. Service queries constrain the resource ID and authenticated userId. Browser-provided user identifiers are never trusted. Unique indexes prevent duplicate provider accounts, preference keys per user, watchlist exchange/symbol pairs and settings per user.

## Authentication

Google identity is linked through provider plus providerAccountId (Google subject). Application session tokens are random opaque values; only the SHA-256 hash is persisted. Sessions have expiration and revocation timestamps. Google access/refresh tokens are not persisted because JARVIS only needs sign-in identity.

## Personal data

Memory content is capped at 2,000 characters and requires explicit user approval. Reminders preserve date-only versus exact-time semantics. Preferences are bounded JSON values. Stock watchlists store symbols only, not price history.

## Migration

Schema is defined; migrations are not applied automatically. Review migration SQL, confirm the target database and back up production before destructive changes.
