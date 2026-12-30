# Roadmap

Planned development of **Auth System**, in two versions:

- **Version 1 (milestones 1–7):** a secure, tested and documented authentication service for one app.
- **Version 2 (milestones 8–14):** a multi-tenant platform. Developers register their apps and use Auth System as the login for their own users, through a hosted login page based on OAuth 2.0 and OpenID Connect.

| Milestone | Focus | Status | Issue |
|---|---|---|---|
| [1. Security & configuration](#1-security--configuration) | Env-based config, secret management | ✅ Done | [#4](https://github.com/madan-stha/auth-system/issues/4) |
| [2. Validation & error handling](#2-validation--error-handling) | Input validation, safe responses | ✅ Done | [#5](https://github.com/madan-stha/auth-system/issues/5) |
| [3. Database & infrastructure](#3-database--infrastructure) | Migrations, Docker | ✅ Done | [#6](https://github.com/madan-stha/auth-system/issues/6) |
| [4. Advanced authentication](#4-advanced-authentication) | Roles, sessions, token reuse detection | ✅ Done | [#7](https://github.com/madan-stha/auth-system/issues/7) |
| [5. Testing & CI](#5-testing--ci) | Unit and e2e tests, GitHub Actions | ✅ Done | [#8](https://github.com/madan-stha/auth-system/issues/8) |
| [6. Frontend](#6-frontend) | UI, form validation, session handling | ✅ Done | [#9](https://github.com/madan-stha/auth-system/issues/9) |
| [7. Documentation & deployment](#7-documentation--deployment) | README and API docs | ✅ Done | [#10](https://github.com/madan-stha/auth-system/issues/10) |
| [8. Applications & separated users](#8-applications--separated-users) | Multi-tenant data model | 🔄 In progress | [#19](https://github.com/madan-stha/auth-system/issues/19) |
| [9. Public-key token signing](#9-public-key-token-signing) | Tokens customers can verify | ⏳ Planned | [#20](https://github.com/madan-stha/auth-system/issues/20) |
| [10. Hosted login](#10-hosted-login) | OAuth 2.0 code flow with PKCE | ⏳ Planned | [#21](https://github.com/madan-stha/auth-system/issues/21) |
| [11. Developer dashboard](#11-developer-dashboard) | Self-service app management | ⏳ Planned | [#22](https://github.com/madan-stha/auth-system/issues/22) |
| [12. Email verification & password reset](#12-email-verification--password-reset) | Account recovery | ⏳ Planned | [#23](https://github.com/madan-stha/auth-system/issues/23) |
| [13. Demo app](#13-demo-app) | Proof that it works for others | ⏳ Planned | [#24](https://github.com/madan-stha/auth-system/issues/24) |
| [14. Deployment & launch](#14-deployment--launch) | Containers, hosting, showcase | ⏳ Planned | [#25](https://github.com/madan-stha/auth-system/issues/25) |

Progress on each milestone is tracked in its GitHub issue.

---

## 1. Security & configuration
- [x] Load all settings from environment variables, validated at startup (`@nestjs/config` + Joi)
- [x] Provide `.env.example`, and keep secrets out of source control
- [x] Sign access and refresh tokens with separate secrets
- [x] Configure CORS origins from the environment
- [x] Remove logging of request data that contains tokens
- [x] Fix the client sign-up endpoint
- [x] Resolve all lint errors

## 2. Validation & error handling
- [x] DTOs with `class-validator` and a global `ValidationPipe` that rejects unknown fields
- [x] Password policy (8–72 characters, mixed case and a number) and email normalization
- [x] Never expose password hashes (`select: false` and a global serializer)
- [x] Constant-time login response for unknown emails
- [x] `409 Conflict` for duplicate emails, including concurrent sign-ups
- [x] Global exception filter with a consistent error format

## 3. Database & infrastructure
- [x] Replace `synchronize` with TypeORM migrations
- [x] Docker Compose for MySQL for local development
- [x] Indexes on refresh tokens, and a scheduled cleanup of expired tokens
- [x] Seed script for demo and admin users

## 4. Advanced authentication
- [x] Role-based access control (`USER`, `ADMIN`) with a `@Roles()` decorator and guard
- [x] Refresh token reuse detection with token families
- [x] Hashed refresh token storage
- [x] Per-device sessions: list sessions, log out of one device or all devices
- [x] Rate limiting on authentication endpoints (`@nestjs/throttler`) and security headers (`helmet`)

## 5. Testing & CI
- [x] End-to-end tests for the full auth flow (register, login, refresh rotation, logout)
- [x] Validation, duplicate-account and error-format tests
- [x] Unit tests for `AuthService`, `UsersService` and guards, with coverage thresholds
- [x] GitHub Actions pipeline: lint, build and tests for API and client, and migrations on MySQL
- [x] Resolve dependency vulnerabilities: upgraded to NestJS 12 (production: 22 → 3 moderate, 0 high or critical)

## 6. Frontend
- [x] Single in-flight token refresh shared by concurrent requests
- [x] Redirect to login when the session can't be restored
- [x] Material UI layout and pages
- [x] Form validation with `react-hook-form` and `zod`, with inline error messages
- [x] Configurable API URL (`VITE_API_URL`)
- [x] Admin and active-sessions pages

## 7. Documentation & deployment
- [x] Project README with architecture, auth flow diagram and setup guide
- [x] OpenAPI / Swagger documentation at `/api/docs`

Containers and hosting moved to [milestone 14](#14-deployment--launch), so the platform is deployed once in its final form.

---

# Version 2: authentication for any app

How it will work:

1. A developer signs up, creates an app and gets a `client_id`.
2. Their app sends users to the hosted login page.
3. After login, the user returns to the app with a one-time code, which the app exchanges for tokens.
4. The app's backend verifies tokens with Auth System's public key.

## 8. Applications & separated users
Let developers register apps, and keep each app's users completely separate.

- [x] Tag the current single-app version as `v1.0.0`
- [x] Treat existing `users` as developer accounts, and add an `applications` table owned by them
- [ ] Add an `app_users` table for each app's end users, unique on (`applicationId`, `email`)
- [x] Generate a `client_id` and client secret per app; store the secret hashed and show it only once
- [x] API to create, list, update and delete apps, and to rotate a client secret
- [x] Per-app redirect URLs, validated when saved (HTTPS only, except localhost)
- [ ] End-to-end tests proving one developer can't read or change another's apps or users

## 9. Public-key token signing
Let customer backends verify tokens without ever holding a key that can create them.

- [ ] Sign access tokens with an asymmetric key (RS256) instead of a shared secret
- [ ] Store signing keys with a key id (`kid`), with private keys encrypted at rest
- [ ] Publish public keys at `/.well-known/jwks.json`
- [ ] Add `iss`, `aud` (the app's `client_id`) and `kid` to tokens, and verify them
- [ ] Key rotation: old public keys stay published until their tokens expire
- [ ] Tests for wrong audience, wrong issuer, unknown key and algorithm confusion

## 10. Hosted login
Let any app send its users to a hosted login page and get tokens back, following OAuth 2.0 and OpenID Connect.

- [ ] `GET /oauth/authorize`: validate the client, exact redirect URL, `state` and PKCE challenge (S256)
- [ ] Hosted login and sign-up pages that show the app's name
- [ ] Short-lived, single-use authorization codes, stored hashed
- [ ] `POST /oauth/token`: exchange a code or refresh token for tokens
- [ ] ID token with `nonce`, a `/oauth/userinfo` endpoint and an OpenID discovery document
- [ ] Refresh rotation, reuse detection and sessions working per app
- [ ] Per-app logout and allowed browser origins (CORS)
- [ ] Tests for replayed codes, wrong PKCE verifier and unregistered redirect URLs

## 11. Developer dashboard
Give developers a UI to manage their apps and users without calling the API by hand.

- [ ] App list and a create-app flow that shows the client secret once
- [ ] App settings: name, redirect URLs, allowed origins, secret rotation, delete
- [ ] Users page per app: search, view sessions, disable or delete a user
- [ ] Per-app statistics: users, new sign-ups, active sessions
- [ ] Quick-start page with copy-paste settings for the app

## 12. Email verification & password reset
Prove that users own their email address, and let them recover their account.

- [ ] Mail service with a local test inbox for development
- [ ] Email verification with single-use, expiring links (tokens stored hashed)
- [ ] Password reset that ends all of the user's sessions
- [ ] Same response whether or not the email exists, with rate limits per IP and per address
- [ ] Hosted pages for verify, forgot password and reset password
- [ ] `email_verified` claim in tokens

## 13. Demo app
Show a separate app using Auth System for login, the way a customer would.

- [ ] Small standalone app that logs in with a standard OpenID Connect library
- [ ] Demo backend that verifies tokens through the JWKS URL
- [ ] Integration guide: from creating an app to a working login
- [ ] End-to-end browser test of the full login redirect

## 14. Deployment & launch
Run the whole platform with one command, and put a public demo online.

- [ ] Dockerfiles for API and client, and a full-stack Compose setup
- [ ] Redis-backed rate limiting, so limits hold across several API instances
- [ ] Audit log of security events (logins, failures, secret and key rotation)
- [ ] Hosted deployment of the platform and the demo app over HTTPS
- [ ] Update the README with the new architecture, screenshots and a demo GIF
- [ ] Repository description and topics
- [ ] Security review against the OWASP ASVS authentication requirements

---

## Future enhancements
- Upgrade to TypeORM 1.x (clears the last 3 moderate advisories, in TypeORM 0.3's glob/minimatch)
- Social sign-in (Google, GitHub), configurable per app
- Two-factor authentication (TOTP) and passkeys
- Token denylist, to end access tokens before they expire
- Teams: several developers managing one app
- Webhooks for user events
- Plans, usage limits and billing
