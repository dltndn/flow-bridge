# Risks And Confirmed Assumptions

## Accepted Flow Side-Effect Windows

### Duplicate comment after a process crash

Flow may accept a comment before the process saves the delivery row. A resend can create the same comment again.

MVP accepts this risk because closing it requires an outbox, reconciliation mechanism, or remote idempotency support outside the intended scope.

### Duplicate anchor after a process crash

Flow may accept an anchor before the process saves its thread mapping. A resend can create another anchor.

MVP accepts this risk for the same reason. Normal application errors after the mapping is saved do not create this duplicate.

## Single-Process Concurrency

The global promise chain prevents normal in-process races, but it is not distributed. Running more than one application instance could create duplicate anchors and use inconsistent SQLite state.

Mitigation: deploy one instance and one mounted database for MVP. Revisit storage and locking before horizontal scaling.

## SQLite Durability

SQLite is appropriate for the small internal workload but depends on correct volume mounting and file permissions.

Mitigations:

- fail startup when the configured location cannot be initialized;
- mount `/app/data` from persistent host storage;
- document `DATA_DIR` and `DB_PATH` as different host/container concerns;
- do not place the database only on the container writable layer.

## Gitea Secret Handling

Risk: an exposed webhook secret allows forged internal events.

Mitigations:

- require `GITEA_WEBHOOK_SECRET` at startup;
- verify raw-body HMAC-SHA256 for every request;
- use timing-safe comparison after a length check;
- never log the secret, signature, or unbounded raw body;
- keep deployment behind an appropriate internal access boundary.

## Flow API Key And Permissions

Risks:

- the API key could leak through logs or examples;
- the key owner may not participate in a mapped project, producing 403;
- all Flow posts and comments appear as the key owner.

Mitigations:

- keep the key only in untracked runtime configuration;
- redact headers and configuration from errors;
- verify project membership before rollout;
- include an explicit membership hint for 403;
- accept personal-account attribution as an approved MVP operating choice.

## Flow Availability And Rate Limits

Flow outages, 429 responses, and 5xx responses delay webhook processing.

Mitigation: use a 10-second per-attempt timeout, retry 429 or 5xx once after one second, then return 500 so Gitea records the failed delivery. Do not add an unbounded retry loop.

## Global Serialization Throughput

One slow Flow call blocks later dispatch operations in the process. This is acceptable for low-volume webhook traffic and keeps anchor creation safe without per-thread locks.

Revisit only if measured webhook volume or latency becomes an operational problem.

## Project Map Errors

A malformed map or incorrect project ID can route notifications incorrectly or make them fail.

Mitigations:

- validate `FLOW_PROJECT_MAP` at startup;
- require a default project;
- keep mapping changes in deployment configuration review;
- verify the API key owner's membership in every target project.

## Confirmed Gitea Payload Behavior

Measured Gitea deliveries established these rules:

- approval, changes requested, and review comment all use `action: "reviewed"` and differ by `review.type`;
- reviewer assignment uses `action: "review_requested"` with `requested_reviewer`;
- a general PR comment arrives in an issue-shaped payload containing `issue`, `comment`, and `is_pull: true`;
- payload fields are sufficient for event classification, so mapping does not rely on version-sensitive event-name headers.

Fixtures under `test/fixtures/gitea/` are the implementation test inputs for the measured cases.

## Accepted Non-Blocking Payload Assumptions

Two cases were not directly captured before implementation planning:

- a merged PR close payload is expected to use the already observed `merged` and `merged_at` fields with `merged=true`;
- a pure issue comment is expected to match the observed PR-comment issue shape with `is_pull: false`.

These are non-blocking because the mapper checks `pull_request.merged` for the first case and the number-based comment rule is independent of `is_pull` for the second. If real payloads differ, update the relevant spec and fixture before changing mapper behavior.

## Flow Rendering

Flow Markdown or HTML rendering of post bodies has not been confirmed. This does not block MVP because templates are designed to remain readable as plain text with visible URLs.

Do not add rendering-specific markup until actual behavior is measured and the template spec is updated.

## Unsupported Event Noise

Organization webhooks may send many events the service does not use. Returning 200 and logging at debug prevents retry noise while preserving the intentionally narrow event scope.

Malformed payloads that claim a supported shape are different: return 400 so the contract error remains visible.
