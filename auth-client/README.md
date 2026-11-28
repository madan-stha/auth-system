# auth-client

The React client for **[Auth System](../README.md)**: React 19, Vite, Material UI, react-hook-form and zod.

```bash
npm install
cp .env.example .env.local   # optional: point VITE_API_URL at another API
npm run dev                  # http://localhost:5173 (expects the API on http://localhost:3000)
```

## Pages

| Page | Route | Access | What it does |
|---|---|---|---|
| Log in | `/login` | Public | Email and password, with inline validation and errors |
| Create account | `/register` | Public | Live password checklist; a taken email is flagged on the field |
| Profile | `/profile` | Signed in | Account details, role and member-since date |
| Sessions | `/sessions` | Signed in | Every signed-in device; sign out one, or all after a confirmation |
| Admin | `/admin` | Admins | Live account and session statistics |

Signed-in users who open `/login` are sent to their profile, signed-out users are sent to login and returned afterwards, and unknown URLs show a 404 page.

## How it handles tokens

- The access token lives **only in memory** (`src/api/axiosClient.ts`), never in `localStorage`.
- On load, the session is restored from the httpOnly refresh cookie.
- A `401` triggers one refresh and a retry. All callers share **one in-flight refresh**, because refresh tokens are single-use and the API treats a second use as theft.
- When a session ends elsewhere (signed out from another device, expired, or revoked by reuse detection), the user is returned to the login page.

## Structure

| Path | Contents |
|---|---|
| `src/api/` | Axios client with the refresh interceptor, typed endpoint wrappers, error messages |
| `src/context/` | Auth state: session restore, login, logout, logout everywhere |
| `src/components/` | App shell and navigation, route guards, auth layout, shared notices |
| `src/pages/` | One file per page, each lazily loaded |
| `src/lib/` | Validation schemas (mirroring the API's rules) and formatting helpers |
| `src/theme.ts` | Design tokens: type scale, colors for light and dark mode, component styles |

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Type-check and build to `dist/` |
| `npm run lint` | ESLint |
| `npm run preview` | Serve the production build locally |
