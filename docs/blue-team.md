# SONGG — Secure Event-Driven Architecture / Blue Team laboratory

## Pattern

REST commands and reads remain synchronous at the browser boundary. A local
authorized operator approves the school. Its public business fields and an
outbox event are committed together. The event is delivered to an authenticated
HTTP webhook on the bus, which persists the receipt before acknowledging it.
Only approved-school events reach the read projection. The browser uses GET to
refresh that projection every 30 seconds while visible, plus manual refresh.
Unchanged projection responses do not cause a new Maps geocoding batch. If the
map SDK fails, the public list remains available.

Student registration events are acknowledged by the bus but not sent to the
map projection. No private student attributes, passwords, tokens or user
location are sent in events. Only approved business addresses go to Google
Maps; the optional map center may disclose the user's chosen location to the
SDK. The tests use a mocked Maps SDK and synthetic data.

## Delivery and operator recovery

Each queue tries transient failures at most eight times (exponential backoff
with jitter); HTTP 408, 425, 429, 5xx and transport errors are retryable.
Other 4xx responses are quarantined immediately. A quarantined item retains
its original ID, payload, failure category and attempt count in the same
private SQLite database. It is excluded from the delivery worker until
expressly requeued by an authorized local operator. Do not requeue before
correcting the root cause. If an acknowledgement was lost, the consumer
deduplicates the original event ID. This is at-least-once delivery, not an
exactly-once distributed transaction.

```sh
# Run locally with the same private SONGG_DATA_DIR as the services.
node --env-file=.env scripts/queue-admin.js list-dead bus
node --env-file=.env scripts/queue-admin.js retry bus EVENT_UUID
```

Replace `bus` with `students` or `schools` for producer queues. The list
exposes only the ID, attempt count, failure time and category, not the body.
This is a local operations interface, not an internet API. Back up the
private databases and define retention/reconciliation before production.
Do not replay mismatched IDs or change payloads by hand.

## Security telemetry

The services emit JSON Lines to stdout with schema `songg.audit.v1`.
Example (synthetic):

```json
{"timestamp":"2026-01-01T12:00:00.000Z","schema":"songg.audit.v1","service":"bus","action":"event_dead_letter","outcome":"failure","eventId":"00000000-0000-4000-8000-000000000001","status":401,"attempt":1,"reason":"http_401"}
```

Collect stdout using an authorized local log agent. Filter on the schema,
parse the JSON and forward only necessary metadata to a SIEM. The logger
does not include arbitrary URLs, headers, IPs, addresses, names, emails,
passwords, token values or payloads. Opaque event IDs enable cross-service
correlation and are still subject to restricted access and retention.
Some manual commands emit operator-only text; startup messages are not audit
events. No live SIEM or ITSM connection is configured.

| Detection hypothesis | Lab rule | Investigation |
|---|---|---|
| Unauthenticated webhook attempts | Count `webhook_rejected` with status 401 by service in a 5-minute window | Check key rotation, clock skew, expected publisher and ingress logs in authorized environment |
| Conflicting event ID | `webhook_rejected` with status 409 | Check publisher idempotency and mismatched messages; don't open duplicate incidents |
| Delivery interruption | Repeated `event_retry`, then `event_dead_letter` for the same opaque event ID | Check downstream availability and queue metadata, manually retry only after remediation |
| Login failures | `request_rejected`, route `/login`, status 401 or 429 | Check known usage patterns and authorized gateway context before escalating |

These are detection hypotheses, not proof of an attack; tune thresholds to
baseline. Use synthetic tests and isolated collectors. For SIEM → ITSM, see
[conceptual architecture](siem-aranda.md).

## CI

The workflow tests the four services, queue migration, retry classification,
quarantine/replay, log redaction, and the frontend. Google Maps is mocked:
no credentials or paid requests. The dependency audit is a separate failing
gate for high/critical findings; successful tests do not override it. No
production deployment, secret rotation, infrastructure provisioning, real map
or SIEM validation is performed by this pipeline. Dependabot proposes
updates; review and test them before merging.
