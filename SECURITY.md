# Security remediation — Escola de Música (SONGG A3)

## Implemented in this branch
- Replaced client-side password comparison and bulk user download with backend login endpoints.
- Passwords are stored as salted scrypt hashes; raw passwords and hashes are excluded from API responses and event payloads.
- Added HttpOnly, SameSite=Lax session cookies with an eight-hour expiry.
- Added exact-origin CORS, Origin validation on browser mutations, request-size limits, security headers, and per-process rate limits.
- Protected student profile and administrative student listing endpoints with authentication/role checks.
- Registration validates required fields and enforces a 12-character minimum password.
- Event bus accepts only allowlisted, HMAC-signed events with a five-minute timestamp window and duplicate-event checks.
- Event history endpoint requires an internal token; school projection service accepts only signed events.
- Public school listing returns only public school attributes; no student endpoint is exposed to anonymous users.
- Removed unused frontend MongoDB connection files containing committed database credentials.
- Removed debug.log and committed node_modules artifacts; added ignore rules for local secrets and logs.
- Moved Google Maps browser key to a Vite build-time environment variable.
- Replaced deprecated Create React App/react-scripts with Vite 8.4.5 and @vitejs/plugin-react 6.4.0 to reduce the frontend dependency attack surface.
- Removed unused MongoDB/Mongoose client dependencies and Nodemon runtime dependencies from the project manifests.

## Required operator actions
1. **Immediately rotate the MongoDB credential and Google Maps key that were committed previously.** Assume compromised. Removing them from the current tree does not remove them from Git history.
2. Review MongoDB audit/access logs, restrict network access, create a least-privilege database user, and confirm that no public database access is enabled.
3. Restrict the replacement Maps key by production HTTP referrers and only the APIs actually required. Set quotas and billing alerts.
4. Generate three independent secrets (AUTH_SECRET, EVENT_SECRET, INTERNAL_TOKEN), each at least 32 random bytes. Do not reuse values or commit the real values. Configure them identically on the relevant backend services.
5. Configure FRONTEND_ORIGIN to the exact deployed frontend origin. Deploy behind HTTPS; production cookies are marked Secure when NODE_ENV=production.
6. Configure VITE_* URLs for deployed services and set VITE_GOOGLE_MAPS_API_KEY at frontend build time.
7. Review Git history and forks for the former secrets. Rotate first; history rewriting alone does not revoke a credential.

## Dependency status
The original lockfiles contained numerous advisories. A non-breaking `npm audit fix` was applied, but the initial audit still reported high/critical advisories in older service tooling and the Create React App dependency tree. Nodemon, unused MongoDB packages and Create React App are being removed/replaced on this branch. The GitHub Actions audit must pass before merge; do not use `npm audit fix --force` blindly because it can introduce breaking major upgrades.

## Architecture and deployment limitations
- The original application stored service data in process memory. This remediation retains in-memory storage for compatibility with the prototype. Data is lost on process restart and is not suitable for production. Replace it with a persistent database, migrations, backups, unique constraints, and transactional outbox before production.
- The event buffer is also in-memory. It is authenticated and deduplicated but is not durable. Use a persistent queue/outbox (e.g. database-backed outbox or managed message broker) before production.
- The in-memory rate limiter is per process. Use a shared store or gateway rate limits for multi-instance deployments.
- The school login endpoint exists, but the current UI still only exposes the student login flow. Add a school login screen and account recovery workflow before launch.
- Google Maps browser keys are not secrets. They must nevertheless be referrer/API restricted and rotated if previously exposed without restrictions.
- Client-side route navigation is not a security boundary; all private data and actions must remain protected by backend authorization.

## Validation required before production
- Run `npm ci` and `npm audit --audit-level=high` in every service and the frontend; remediate all high/critical advisories in the lockfiles.
- Run `npm run build` in `projeto_front` and test all screens after the Vite migration.
- Add integration tests for login, authorization, CSRF/cookie behavior, event signature/replay, validation, and rate limits.
- Run DAST (OWASP ZAP) and authenticated authorization tests against staging.
- Configure TLS at the reverse proxy and verify HTTPS-only deployment.
- Review privacy notices, lawful basis, retention, and data-subject workflows for CPF and other personal data under LGPD.
