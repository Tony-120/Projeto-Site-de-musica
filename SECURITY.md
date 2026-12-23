# Security remediation — Escola de Música (SONGG A3)

## Implemented in this branch
- Replaced client-side password comparison and bulk user download with a backend login endpoint.
- Passwords are stored as salted scrypt hashes; raw passwords and hashes are excluded from API responses and event payloads.
- Added HttpOnly, SameSite=Lax session cookies with an eight-hour expiry.
- Added exact-origin CORS with credentials, request size limits, security headers, and in-memory rate limits.
- Protected student profile and administrative student listing endpoints with authentication/role checks.
- School and student registration validate required fields and enforce a 12-character minimum password.
- Event bus accepts only allowlisted, HMAC-signed events with a five-minute timestamp window and duplicate-event checks.
- Event history endpoint requires an internal token; school projection service accepts only signed events.
- Public school listing returns only public school attributes; no student endpoint is exposed to anonymous users.
- Removed unused frontend MongoDB connection files containing committed database credentials.
- Removed debug.log from the tracked project and added ignore rules for local secrets and logs.
- Moved the Google Maps browser key to a build-time environment variable.

## Required operator actions
1. **Immediately rotate the MongoDB credential and Google Maps key that were committed previously.** Assume compromised. Removing them from the current tree does not remove them from Git history.
2. Review MongoDB audit/access logs, restrict network access, create a least-privilege database user, and confirm that no public database access is enabled.
3. Restrict the replacement Maps key by production HTTP referrers and only the APIs actually required. Set quotas and billing alerts.
4. Generate three independent secrets (AUTH_SECRET, EVENT_SECRET, INTERNAL_TOKEN), each at least 32 random bytes. Do not reuse values or commit the real values. Configure them identically on the relevant backend services.
5. Configure FRONTEND_ORIGIN to the exact deployed frontend origin. Deploy behind HTTPS; production cookies are marked Secure when NODE_ENV=production.
6. Configure REACT_APP_* URLs for the deployed services and set REACT_APP_GOOGLE_MAPS_API_KEY at frontend build time.
7. Review Git history and forks for the former secrets. Rotate first; history rewriting alone does not revoke a credential.

## Architecture and deployment limitations
- The original application stored service data in process memory. This remediation retains in-memory storage for compatibility with the existing prototype. Data is lost on process restart and is not suitable for production. Replace it with a persistent database, migrations, backups, unique constraints, and transactional outbox before production.
- The event buffer is also in-memory. It is authenticated and deduplicated but is not durable. Use a persistent queue/outbox (e.g. database-backed outbox or managed message broker) before production.
- The current in-memory rate limiter is per process. Use a shared store or gateway rate limits for multi-instance deployments.
- The school login endpoint exists, but the current UI still only exposes the student login flow. Add a school login screen and account recovery workflow before launch.
- Google Maps browser keys are not secrets. They must nevertheless be referrer/API restricted and rotated if previously exposed without restrictions.

## Validation required before production
- Run `npm ci` and `npm audit --audit-level=high` in each service and the frontend; remediate every high/critical advisory in the lockfiles.
- Add automated tests for password hashing, login, authorization, CSRF/cookie behavior, event signature/replay, validation, and rate limits.
- Run DAST (OWASP ZAP) and an authenticated authorization test suite against a staging deployment.
- Configure TLS at the reverse proxy and verify HTTPS-only deployment.
- Review privacy notices, lawful basis, retention, and data-subject workflows for CPF and other personal data under LGPD.
