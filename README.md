# Auth System

A full stack **JWT authentication** reference project: a **NestJS** API with short-lived access tokens, **rotating refresh tokens** stored in the database, and a **React** client that keeps users signed in silently.

[![CI](https://github.com/madan-stha/auth-system/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/madan-stha/auth-system/actions/workflows/ci.yml)
![NestJS](https://img.shields.io/badge/NestJS-12-E0234E?logo=nestjs&logoColor=white)
![TypeORM](https://img.shields.io/badge/TypeORM-MySQL-4479A1?logo=mysql&logoColor=white)
![Passport JWT](https://img.shields.io/badge/Passport-JWT-34E27A?logo=passport&logoColor=white)
![React](https://img.shields.io/badge/React-19-20232A?logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)

## Features

- **Register and log in** with email and password (hashed with **bcrypt**)
- **Access token** (JWT, 15 min) sent as a `Bearer` header and kept **in memory** on the client, never in `localStorage`
- **Refresh token** (JWT, 7 days) in an **`httpOnly`, `sameSite=strict` cookie** that is only sent to `/auth/refresh`, so page scripts can't read it
- **Refresh token rotation**: every refresh revokes the old token and issues a new one in the same session. Only a SHA-256 hash of each token id is stored.
- **Refresh token reuse detection**: replaying an already-rotated refresh token (a sign it was stolen) revokes the whole session
- **Silent session restore**: on page load the client calls `/auth/refresh` to sign the user back in
- **Automatic retry**: an Axios interceptor catches a `401`, refreshes the token once and replays the original request
- **Per-device sessions**: list your sessions (browser, IP, last activity), revoke one, log out of this device or of all devices
- **Protected routes** on both sides: a Passport `JwtAuthGuard` on the API and a `ProtectedRoute` component on the client
- **Client UI** (Material UI, light and dark mode): profile, a **sessions page** to sign out any device, an admin dashboard, and forms with inline validation that mirrors the API's rules
- **Validated configuration**: the API refuses to start if a secret is missing, shorter than 32 characters, or used for two purposes
- **Input validation**: DTOs reject bad input and unknown fields with clear `400` messages. Passwords need 8–72 characters with mixed case and a number, and emails are normalized (trimmed and lowercased).
- **Password hashes never leave the server**: not loaded by default, and stripped from every response
- **No account enumeration by timing**: login takes the same time whether or not the email exists
- **`409 Conflict` for duplicate emails**, safe under concurrent sign-ups
- **Consistent errors**: every error is `{ statusCode, error, message, path, timestamp }`, and internal details are never exposed
- **Role-based access control**: `user` and `admin` roles carried in the access token, with a `@Roles()` decorator and `RolesGuard` (`403` for other roles)
- **App registration** (version 2, in progress): developers register their apps and get a `client_id` and a client secret, which is shown once and stored only as a hash. Each developer can reach only their own apps.
- **Separate users per app** (version 2, in progress): the same email in two apps is two unrelated users with their own passwords, kept apart from developer accounts
- **Public-key access tokens** (RS256): anyone can verify a token with the keys at `/.well-known/jwks.json`, but only this API can create one. Private keys are encrypted in the database and can be rotated without logging anyone out.
- **Hosted login**: apps send their users to a login page on this server and get them back with a one-time code (OAuth 2.0 authorization code flow with PKCE). The app never sees a password. Users stay logged in through rotating refresh tokens, and a stolen one ends its session.
- **OpenID Connect**: apps can connect with a standard login library, which configures itself from `/.well-known/openid-configuration`. Tested with [`openid-client`](https://github.com/panva/openid-client).
- **Rate limiting** per IP on every route, with a much stricter limit on login and sign-up against password guessing (`429`)
- **Security headers** with `helmet`
- **End-to-end tests** for the full auth flow, running against an in-memory database

## How it works

```mermaid
sequenceDiagram
    autonumber
    participant C as React client
    participant A as NestJS API
    participant DB as MySQL

    C->>A: POST /auth/login {email, password}
    A->>DB: find user, bcrypt.compare
    A->>DB: save refresh token record (jti, expiresAt)
    A-->>C: { access_token } + Set-Cookie: refresh_token (httpOnly)

    C->>A: GET /users/me (Authorization: Bearer access_token)
    A-->>C: user profile

    Note over C,A: 15 minutes later the access token expires
    C->>A: GET /users/me (expired token)
    A-->>C: 401 Unauthorized
    C->>A: POST /auth/refresh (cookie sent automatically)
    A->>DB: check jti exists, not revoked, not expired
    A->>DB: revoke old jti, save new jti
    A-->>C: { new access_token } + Set-Cookie: new refresh_token
    C->>A: retry GET /users/me with the new token
    A-->>C: user profile
```

### Why two tokens?
| | Access token | Refresh token |
|---|---|---|
| Lifetime | 15 minutes | 7 days |
| Where it lives | Client memory (JS variable) | `httpOnly` cookie, path `/auth/refresh` |
| Sent with | Every API call (`Authorization` header) | Only the refresh call |
| Signed with | RS256 private key, verified with the public key | `JWT_REFRESH_SECRET` (only this API reads it) |
| Revocable | No, expires quickly | Yes, through its DB record |

A stolen access token is only useful for a few minutes. The refresh token can't be read by JavaScript (protection against XSS), and `sameSite=strict` protects it against CSRF.

### Sessions and reuse detection

Every login starts a **session**: a family of refresh tokens that share one id. Each refresh rotates to a new token in the same family, so only one token per session is valid at a time.

- **Reuse detection**: if a token that was already rotated is presented again, two parties hold the same token, so one of them stole it. The server revokes the **whole session**, and both the attacker and the real user have to log in again.
- **Grace window**: a token reused within `REFRESH_REUSE_GRACE_SECONDS` (default 10 s) of its rotation is only rejected. That is almost always two tabs refreshing at the same moment, not theft.
- **Race-safe rotation**: the old token is claimed with a conditional `UPDATE ... WHERE revoked = false`, so of several simultaneous refreshes with one token exactly one succeeds.
- **Hashed storage**: the database holds only a SHA-256 hash of each token id.
- The client shares one in-flight refresh between all requests, so it never spends its own token twice.

Access tokens are stateless, so an access token from an ended session stays valid until it expires (at most `JWT_ACCESS_TTL`, 15 minutes by default).

### Signing keys

Access tokens name the key that signed them (`kid`), who issued them (`iss`) and who they are for (`aud`): this API's developer accounts, or the `client_id` of a registered app. A token for one audience is rejected by every other.

The first key pair is created on first use. To replace it:

```bash
npm run keys:rotate                  # planned: nobody is logged out
npm run keys:rotate -- --immediate   # the key has leaked: drop it now
```

A planned rotation publishes the new key 10 minutes before it signs anything, so verifiers that cache the key list already have it. The old key stays published until its last token has expired. An immediate rotation makes existing access tokens invalid; clients get a new one through their refresh token. Running API instances notice it within a minute.

**Upgrading from 1.0:** replace `JWT_ACCESS_SECRET` with `KEY_ENCRYPTION_SECRET`, set `ISSUER_URL` in production, and run the migrations. Signed-in users stay signed in, because the client refreshes its token automatically.

### Hosted login

Most apps should use an OpenID Connect library and give it three things: the issuer (`ISSUER_URL`), the `client_id` and the client secret. The library does the rest. With `openid-client` in Node.js:

```js
const config = await client.discovery(new URL(ISSUER_URL), CLIENT_ID, CLIENT_SECRET);
const verifier = client.randomPKCECodeVerifier();   // keep in the user's session
const loginUrl = client.buildAuthorizationUrl(config, {
  redirect_uri: 'https://myshop.example/callback',
  scope: 'openid email profile',
  code_challenge: await client.calculatePKCECodeChallenge(verifier),
  code_challenge_method: 'S256',
});
// Redirect the user to loginUrl. When they come back to the callback:
const tokens = await client.authorizationCodeGrant(config, callbackUrl, { pkceCodeVerifier: verifier });
const user = tokens.claims();                       // { sub, email, name, ... }
```

| Scope | Gives the app |
|---|---|
| `openid` | An ID token and access to `/oauth/userinfo`, with the user's id (`sub`) |
| `email` | `email`, and `email_verified` (always `false` until email verification exists) |
| `profile` | `name`, if the user entered one |

What happens underneath, or how to do it without a library:

1. The app creates a random `code_verifier` and sends the browser to:
   ```
   /oauth/authorize?response_type=code&client_id=app_...&redirect_uri=https://myshop.example/callback
     &state=RANDOM&code_challenge=BASE64URL_SHA256_OF_VERIFIER&code_challenge_method=S256
   ```
   Add `scope` to ask for user details, and `prompt=create` to open the sign-up form first.
2. The user logs in or signs up on the hosted page, then returns to `redirect_uri` with `code`, `state` and `iss`. The app checks that `state` is the value it sent.
3. The app's backend exchanges the code within a minute:
   ```bash
   curl http://localhost:3000/oauth/token -u "$CLIENT_ID:$CLIENT_SECRET" \
     -d grant_type=authorization_code -d code="$CODE" \
     -d redirect_uri=https://myshop.example/callback -d code_verifier="$VERIFIER"
   ```
4. It receives an `access_token` whose `sub` is the user's id and whose `aud` is the app's `client_id`, and a `refresh_token`.
5. When the access token expires, the backend swaps the refresh token for new tokens. Each refresh token works once, so it must store the new one:
   ```bash
   curl http://localhost:3000/oauth/token -u "$CLIENT_ID:$CLIENT_SECRET" \
     -d grant_type=refresh_token -d refresh_token="$REFRESH_TOKEN"
   ```
6. To log the user out, it ends the session. Access tokens already issued work until they expire:
   ```bash
   curl http://localhost:3000/oauth/revoke -u "$CLIENT_ID:$CLIENT_SECRET" -d token="$REFRESH_TOKEN"
   ```

A code works once, only for the app it was issued to, and only with the right `code_verifier`. If a code or a refresh token is used a second time, it may have been stolen, so the session ends. As above, a refresh token repeated within `REFRESH_REUSE_GRACE_SECONDS` is only refused.

**Apps without a backend** (single-page and mobile apps) can't keep a secret. Register them with `"type": "public"`: they get none, and send `client_id` in the body instead of HTTP Basic. PKCE protects their codes. If the app calls `/oauth/token` or `/oauth/userinfo` from a website, add that website to `allowedOrigins`, e.g. `https://myshop.example`; scripts on any other website are refused. Mobile apps need an `https` redirect URL that opens the app; custom schemes such as `myapp://` aren't supported.

**Logging out through the browser:** send the user to `/oauth/logout?id_token_hint=ID_TOKEN&post_logout_redirect_uri=...`. It ends the session and returns to the app. The address must be in the app's `postLogoutRedirectUrls`; without one, the user sees a confirmation page.

## API

Interactive docs (Swagger UI) are served at **http://localhost:3000/api/docs** while the API runs, and the OpenAPI document at `/api/docs-json`. To try a protected endpoint, log in with `POST /auth/login`, click **Authorize** and paste the `access_token`.

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/users/register` | – | Create an account `{ email, password, name? }` |
| `POST` | `/auth/login` | – | Log in `{ email, password }`. Returns `access_token` and sets the refresh cookie. |
| `POST` | `/auth/refresh` | Refresh cookie | Rotates the refresh token and returns a new `access_token` |
| `POST` | `/auth/logout` | Bearer | Ends the current session (this device) and clears the cookie |
| `POST` | `/auth/logout-all` | Bearer | Ends every session of the user, on every device |
| `GET` | `/auth/sessions` | Bearer | Active sessions: browser, IP, start time, last activity; `current` marks this device |
| `DELETE` | `/auth/sessions/:id` | Bearer | Ends one session (e.g. a lost phone); `404` if it is not yours |
| `GET` | `/users/me` | Bearer | The signed-in user's profile |
| `GET` | `/users/summary` | Bearer, **admin** | Account statistics: users, admins, new sign-ups, active sessions |
| `GET` | `/.well-known/jwks.json` | – | Public keys that verify access tokens |
| `GET` | `/oauth/authorize` | – | Hosted login page for a registered app |
| `GET` | `/oauth/logout` | ID token | Log the user out through the browser |
| `POST` | `/oauth/token` | Client id, and secret if it has one | Exchange a one-time code or a refresh token for new tokens |
| `GET` | `/oauth/userinfo` | App user's token | The user's id and, depending on the scopes, email and name |
| `GET` | `/.well-known/openid-configuration` | – | OpenID Connect discovery |
| `POST` | `/oauth/revoke` | Client id, and secret if it has one | End a user's session in the app |
| `POST` | `/applications` | Bearer | Register an app `{ name, type?, redirectUrls?, postLogoutRedirectUrls?, allowedOrigins? }`. Returns the `clientSecret` once, unless `type` is `public`. |
| `GET` | `/applications` | Bearer | Your apps |
| `GET` | `/applications/:clientId` | Bearer | One of your apps; `404` if it is not yours |
| `PATCH` | `/applications/:clientId` | Bearer | Change anything except `type` |
| `POST` | `/applications/:clientId/rotate-secret` | Bearer | Replace the client secret; the old one stops working at once |
| `DELETE` | `/applications/:clientId` | Bearer | Delete the app and all its users |
| `GET` | `/applications/:clientId/users` | Bearer | Your app's users, newest first (`?limit=50&offset=0`) |
| `GET` | `/applications/:clientId/users/:userId` | Bearer | One of your app's users |
| `DELETE` | `/applications/:clientId/users/:userId` | Bearer | Delete one of your app's users |

Redirect URLs must use `https`, except on `localhost`, and may not contain wildcards, fragments or credentials.

### Error responses
Every error uses the same format:
```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": ["password must be longer than or equal to 8 characters"],
  "path": "/users/register",
  "timestamp": "2026-11-22T10:15:30.000Z"
}
```
| Status | When |
|---|---|
| `400` | Invalid or unknown fields in the request body |
| `401` | Wrong credentials, or a missing, expired or revoked token |
| `403` | Authenticated, but the role is not allowed (e.g. a non-admin on an admin route) |
| `409` | Email already registered |
| `429` | Too many requests from this IP; see the `Retry-After` header |
| `500` | Unexpected error (details are logged on the server, never returned) |

## Project structure

```
auth-system/
├── auth-backend/                 NestJS API (port 3000)
│   ├── src/config/               env validation schema (Joi)
│   ├── src/database/             TypeORM config, migrations, seed script
│   ├── src/auth/                 login, refresh, logout, JWT strategy + guard, token cleanup job
│   ├── src/users/                user entity, register, profile
│   ├── src/applications/         apps registered by developers, client secrets, redirect URLs
│   ├── src/app-users/            end users of each app
│   ├── src/keys/                 signing keys, JWKS endpoint, key rotation
│   ├── src/oauth/                hosted login page, one-time codes, app sessions, token endpoint
│   ├── src/common/               exception filter, input transforms
│   ├── docker-compose.yml        local MySQL (+ optional Adminer)
│   └── .env.example
├── auth-client/                  React + Vite + Material UI client (port 5173)
│   ├── src/api/                  token storage, shared refresh + retry interceptor, typed endpoints
│   ├── src/context/              AuthProvider (session restore, login, logout everywhere)
│   ├── src/components/           app shell and nav, route guards, shared layouts
│   ├── src/pages/                Login, Register, Profile, Sessions, Admin (lazily loaded)
│   └── src/lib/                  zod schemas mirroring the API, formatting helpers
└── ROADMAP.md
```

## Getting started

**Requirements:** Node.js 22.12+ (or 20.19+), and Docker (or your own MySQL 8.4)

### 1. Configure the API
```bash
cd auth-backend
npm install
cp .env.example .env
```
Fill in `.env`: choose a `DB_PASSWORD`, and set two **different** secrets, `KEY_ENCRYPTION_SECRET` and `JWT_REFRESH_SECRET`. Generate each one with:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

### 2. Start MySQL and create the schema
```bash
docker compose up -d       # MySQL 8.4 on 127.0.0.1:3306, using the DB_* values from .env
npm run migration:run      # create the tables
npm run seed               # optional: demo@example.com / Demo-passw0rd, plus an admin user
```
<details>
<summary>Using your own MySQL instead of Docker</summary>

```sql
CREATE DATABASE auth_system;
CREATE USER 'auth_app'@'127.0.0.1' IDENTIFIED BY 'choose-a-strong-password';
GRANT ALL PRIVILEGES ON auth_system.* TO 'auth_app'@'127.0.0.1';
```
Then run `npm run migration:run`.
</details>

### 3. Run the API
```bash
npm run start:dev
```
The API listens on http://localhost:3000. Browse and try every endpoint at http://localhost:3000/api/docs.

### 4. Run the client
```bash
cd auth-client
npm install
npm run dev
```
Open http://localhost:5173, register an account and log in. To point the client at another API, copy `auth-client/.env.example` to `.env.local` and set `VITE_API_URL`.

## Database migrations

The schema is managed only by TypeORM migrations in `auth-backend/src/database/migrations` (`synchronize` is always off).

```bash
npm run migration:generate -- src/database/migrations/AddSomething   # after changing an entity
npm run migration:run                                                # apply pending migrations
npm run migration:revert                                             # undo the last migration
npm run migration:show                                               # list applied / pending
```

Expired refresh tokens are deleted by an hourly background job. Revoked tokens are kept until they expire, so replaying one is still recognised as revoked.

## Environment variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `CORS_ORIGIN` | ✅ | – | Allowed client origins, comma-separated |
| `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME` | ✅ | – | MySQL credentials |
| `DB_HOST`, `DB_PORT` | | `127.0.0.1`, `3306` | MySQL host and port |
| `DB_SSL` | | `false` | Set to `true` if MySQL runs on another machine. Encrypts the connection and checks the server's certificate |
| `ISSUER_URL` | in production | `http://localhost:3000` | Public URL of the API, without a trailing slash; the tokens' `iss` |
| `KEY_ENCRYPTION_SECRET` | ✅ | – | At least 32 characters. Encrypts the private signing keys; back it up |
| `JWT_REFRESH_SECRET` | ✅ | – | At least 32 characters, different from `KEY_ENCRYPTION_SECRET` |
| `JWT_ACCESS_TTL` | | `15m` | Access token lifetime, e.g. `30s`, `15m` or `1h` |
| `JWT_REFRESH_TTL_DAYS` | | `7` | Refresh token lifetime in days, for developers and app users |
| `REFRESH_REUSE_GRACE_SECONDS` | | `10` | A just-rotated token reused within this window is only rejected (two tabs refreshing at once), not treated as theft. `0` disables |
| `PORT` | | `3000` | API port |
| `RATE_LIMIT_TTL_SECONDS` | | `60` | Rate-limit window |
| `RATE_LIMIT_MAX` | | `100` | Requests per IP per window, on every route |
| `AUTH_RATE_LIMIT_MAX` | | `5` | Requests per IP per window on login and sign-up |
| `SWAGGER_ENABLED` | | `true` | Serve Swagger UI at `/api/docs`; set to `false` to hide it in production |
| `SEED_ADMIN_PASSWORD` | | random | Admin password for `npm run seed` (generated and printed once if empty) |

## Testing and CI

- **Unit tests** (`npm run test:cov`) cover the auth, users, cleanup, roles and error-handling code with mocked repositories. Core files are at 100% line coverage, and the run fails if any drops below 90%.
- **End-to-end tests** (`npm run test:e2e`) boot the real app against an in-memory SQL database and exercise every endpoint: sign-up, login, rotation, reuse detection, sessions, roles, validation, rate limits and error format.
- **GitHub Actions** runs on every push and pull request: lint, build and all tests for the API and the client, plus a job on **MySQL 8.4** that applies, reverts and re-applies every migration, checks the schema matches the entities, seeds, and smoke-tests the running API.

## Scripts

| | API (`auth-backend`) | Client (`auth-client`) |
|---|---|---|
| Dev server | `npm run start:dev` | `npm run dev` |
| Build | `npm run build` | `npm run build` |
| Lint | `npm run lint` | `npm run lint` |
| Tests | `npm test`, `npm run test:cov`, `npm run test:e2e` | – |
| Database | `npm run migration:run`, `npm run seed` | – |
| Signing keys | `npm run keys:rotate` | – |

## Roadmap

See **[ROADMAP.md](ROADMAP.md)** for the full plan. Coming next:

- **Version 2: login for any app.** Developers will register their apps and use Auth System as a hosted login for their own users (OAuth 2.0 / OpenID Connect).
- Docker setup and a hosted demo

## Author

**Madan Shrestha**, backend-focused full stack developer
[GitHub](https://github.com/madan-stha) · [LinkedIn](https://www.linkedin.com/in/madan-shrestha-09514216b/)
