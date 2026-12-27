# Google Auth + Deployment

## Implementation Plan

1. Create one Google OAuth `Web application` client in Google Cloud Console.
2. Add local and production frontend domains to `Authorized JavaScript origins`.
3. Keep a production API callback URI ready in `Authorized redirect URIs` for future server-side code flow upgrades.
4. Add `VITE_GOOGLE_CLIENT_ID` on the frontend and `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `JWT_SECRET` on the backend.
5. Render the Google sign-in button with `@react-oauth/google`.
6. Send the returned Google credential to the backend over HTTPS.
7. Verify the Google ID token on the backend with `google-auth-library`.
8. Issue a signed session JWT in an `httpOnly` cookie.
9. Hydrate the current auth session on app load and show the user profile in the top bar.
10. Deploy the frontend and backend with HTTPS, update Google Console origins, and test login on the live domain.

## Frontend Files

- `src/main.jsx`: wraps the app in `GoogleOAuthProvider` when `VITE_GOOGLE_CLIENT_ID` is present.
- `src/components/GoogleAuthControl.jsx`: renders the Google login button, error state, and signed-in profile.
- `src/App.jsx`: passes auth state and Google auth actions into the dashboard shell.
- `src/components/DashboardShell.jsx`: places Google login in the top navbar.
- `src/hooks/useDashboardRuntime.js`: fetches the current session, posts the Google credential to the backend, and handles sign-out.
- `src/services/dashboardApi.js`: contains `fetchAuthSession`, `authenticateWithGoogle`, and `logoutAuthSession`.

## Backend Files

- `backend/src/routes/authRoutes.js`: `GET /api/auth/session`, `POST /api/auth/google`, `POST /api/auth/logout`.
- `backend/src/services/googleAuthService.js`: verifies Google ID tokens and issues signed session JWT cookies.
- `backend/src/middleware/authSession.js`: reads and validates the auth cookie on every request.
- `backend/src/config/env.js`: centralizes OAuth, CORS, and cookie configuration.
- `backend/src/app.js`: applies credentialed CORS and mounts `/api/auth`.

## Environment Setup

Use `.env.example` as the base.

Frontend:

- `VITE_API_BASE_URL`
- `VITE_GOOGLE_CLIENT_ID`

Backend:

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_IDS`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI`
- `JWT_SECRET`
- `CORS_ORIGINS`
- `AUTH_COOKIE_*`

## Google Console Configuration

### Local development

Authorized JavaScript origins:

- `http://localhost:5173`
- `http://127.0.0.1:5173`

Authorized redirect URIs:

- `http://localhost:4000/api/auth/google/callback`
- `http://127.0.0.1:4000/api/auth/google/callback`

### Production

Authorized JavaScript origins:

- `https://app.yourdomain.com`

Authorized redirect URIs:

- `https://api.yourdomain.com/api/auth/google/callback`

## Deployment Steps

### Frontend

1. Deploy the Vite app to Vercel or Netlify.
2. Set:
   - `VITE_API_BASE_URL=https://api.yourdomain.com`
   - `VITE_GOOGLE_CLIENT_ID=your-google-web-client-id.apps.googleusercontent.com`
3. Point a custom domain such as `app.yourdomain.com`.

### Backend

1. Deploy the Express API to a Node.js host such as Railway, Render, Fly.io, or a VPS.
2. Set:
   - `NODE_ENV=production`
   - `PORT`
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_IDS`
   - `GOOGLE_CLIENT_SECRET`
   - `JWT_SECRET`
   - `CORS_ORIGINS=https://app.yourdomain.com`
   - `AUTH_COOKIE_SECURE=true`
   - `AUTH_COOKIE_SAMESITE=lax`
3. Point a custom API domain such as `api.yourdomain.com`.
4. Ensure HTTPS is active before testing Google sign-in.

## Common Errors

### `origin_mismatch`

- The current frontend URL is missing from `Authorized JavaScript origins`.

### `redirect_uri_mismatch`

- The callback URI configured in Google Cloud Console does not match the one you are testing.

### `Google OAuth is not configured on the server`

- `GOOGLE_CLIENT_ID` or `GOOGLE_CLIENT_IDS` is missing on the backend.

### `Google did not return a valid sign-in credential`

- The GIS script loaded, but the browser did not complete sign-in or the credential callback failed.

### Session works locally but not in production

- `CORS_ORIGINS` is wrong, cookies are not marked `Secure`, or the frontend is still pointed at the wrong API base URL.

## Production Notes

- The current implementation uses the Google Identity Services sign-in button and backend ID token verification.
- `GOOGLE_CLIENT_SECRET` is kept server-side for future auth-code flows and restricted-scope integrations.
- For long-term production hardening, the next step is persisting users in a database instead of relying only on the signed session cookie.
