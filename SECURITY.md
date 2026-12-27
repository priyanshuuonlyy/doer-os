# Security Policy & Architecture

## Secret & Data Hygiene
- No `.env` files, API keys, service account JSONs, private keys, model weights, server logs, or runtime interaction datasets are committed to this repository.
- Pre-commit scans verify staged files contain zero real credentials, tokens, or personal emails.
- Local backend files under `backend/src/data/*.json` and `backend/src/data/*.jsonl` as well as stale Android bundled web assets (`android/app/src/main/assets/public/`) are excluded via `.gitignore`.

## Application Hardening
- **Firebase Hosting & Express Security Headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), microphone=(self), geolocation=(), payment=()`, `Strict-Transport-Security`, and `x-powered-by` disabled on Express.
- **Firestore Rules (`firestore.rules`):** Default-deny catch-all, strict ownership isolation (`isOwner` / `isDocOwner`), server-only writes on `subscriptions` & `usage`, and PII-free schema enforcement (`hasOnly`) on create-only `interaction_logs` & `rag_corrections`.
- **PII Masking:** Interaction logs mask emails, phone numbers, API tokens, card numbers, IPv4 addresses, and ID numbers client-side and server-side before storage.
- **API Guarding & Rate Limiting:** Express routes enforce global (150/min), chat (20/min), and media/voice (30/min) rate limits, structured non-leaky JSON error responses in production, SSRF private-IP filtering, and `requireAuth` middleware.
- **Static Hosting Isolation:** `src/services/apiAvailability.js` skips relative `/api/*` requests when no backend API is configured, preventing unintended requests or HTML-as-JSON parsing errors.

## Reporting a Vulnerability
If you discover a security issue in Doer OS, please open a private security advisory on GitHub instead of posting sensitive details or credentials in a public issue.
