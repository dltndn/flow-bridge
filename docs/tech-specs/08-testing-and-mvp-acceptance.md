# Testing And MVP Acceptance

## Required MVP Features

1. NestJS 11 application on Node.js 22 with TypeScript 5.
2. Validated environment configuration and `.env.example`.
3. Unauthenticated `GET /health`.
4. Flow post and comment client with envelope validation, timeout, and bounded retry.
5. SQLite thread and delivery store with startup initialization and 30-day delivery cleanup.
6. Serialized `BridgeService` dispatch with thread and delivery idempotency.
7. Raw-body Gitea signature verification.
8. Payload-based Gitea event mapping for every supported MVP event.
9. Centralized Gitea message templates and Flow length limits.
10. `POST /webhooks/gitea` integration with correct success and failure responses.
11. Docker image and Compose deployment with persistent SQLite storage.
12. Root README with setup, configuration, Gitea webhook, Flow membership, run, test, and recovery instructions.

## Excluded From MVP

- Message queues, automatic background retries, reconciliation, or outbox processing.
- Horizontal scaling or distributed concurrency control.
- Management UI, metrics dashboard, or administrative API.
- Flow-to-Gitea writes.
- User mapping, mentions, tasks, schedules, or todos.
- Issue lifecycle and PR synchronization delivery.
- Anchor-title edits after PR title changes.
- Production-grade load, chaos, or exhaustive browser testing.

## Test Strategy

### Gitea event mapper

Use measured payload fixtures under `test/fixtures/gitea/` and verify:

- each supported payload maps to the expected `BridgeEvent`;
- merged and unmerged close events remain distinct;
- the three `action=reviewed` variants use `review.type` correctly;
- general PR comments and issue comments use the same number-based thread-key rule;
- unsupported events return `null`;
- supported-looking malformed payloads fail validation.

### Templates

Verify:

- full-name fallback to login;
- optional empty content omission;
- PR body and general comment excerpt limits;
- final title and body limits;
- non-empty anchor bodies;
- expected Korean event wording and visible URLs.

### Bridge service

Use a mocked `FlowClient` and isolated in-memory SQLite where supported. Verify:

- new thread creation;
- existing thread no-op;
- comment on an existing thread;
- lazy anchor creation followed by comment creation in order;
- duplicate delivery no-op;
- successful operations record delivery;
- Flow failure does not record delivery;
- lazy anchor mapping survives a later comment failure;
- concurrent calls execute serially;
- one rejected dispatch does not break later dispatches.

### Thread store

Verify schema initialization, thread lookups/inserts, delivery lookups/inserts, primary-key behavior, and cleanup of rows older than 30 days.

### Flow client

With mocked `fetch` or a local mock server, verify:

- request paths, headers, and minimal bodies;
- post ID extraction;
- success requires both HTTP 2xx and `response.success === true`;
- malformed envelopes fail;
- 429 and 5xx retry once after the configured delay;
- other 4xx responses do not retry;
- timeouts fail;
- 403 errors include the membership hint;
- errors and logs do not expose the API key.

### Webhook end-to-end

With `supertest` and mocked Flow egress, verify:

- correct signature returns 2xx for a supported delivery;
- missing, malformed, or incorrect signature returns 401;
- unsupported event returns 200 with no Flow call;
- malformed supported payload returns 400;
- duplicate delivery returns 200 with no repeated Flow call;
- a comment without an anchor calls create-post before create-comment;
- final Flow failure returns 500 and remains retryable by resending.

## Implementation Priority

1. Scaffold runtime, configuration, and health.
2. Implement the Flow client.
3. Implement SQLite storage.
4. Implement the bridge domain and serialized dispatch.
5. Implement Gitea signature verification, mapping, and templates.
6. Integrate the webhook controller and modules.
7. Complete unit and end-to-end coverage.
8. Add Docker, Compose, environment examples, README, and final acceptance.

The detailed dependency order and task completion rules are in `docs/plans/initial-implementation-plan.md`.

## Acceptance Criteria

### Runtime And Configuration

- Required configuration failures stop startup with a clear error.
- Raw request bodies are available for Gitea verification.
- `GET /health` returns 200 without authentication.
- The application builds and starts with supported Node and Nest versions.

### Flow Boundary

- Post and comment bodies match the documented minimal Flow API contract.
- Timeout, envelope checks, and bounded retries behave as specified.
- Safe errors contain actionable metadata without credentials.
- A real Flow smoke post is performed only with explicit user authorization; when not authorized, the skipped external check is reported.

### Persistence And Dispatch

- A new thread creates exactly one Flow post and persists its mapping.
- Later events use comments on the mapped post.
- A first comment creates the anchor before the comment.
- Duplicate completed deliveries create no Flow side effect.
- Failures remain eligible for manual resend.
- Concurrent first deliveries cannot create two anchors during normal process operation.

### Gitea Integration

- Raw-body signature verification accepts valid requests and rejects invalid ones.
- Supported measured payloads map to the documented event and text.
- Unsupported events are acknowledged without Flow writes.
- The same repository number produces the same thread key for PR and issue-shaped comment payloads.

### Deployment And Operations

- `npm test` and `npm run build` pass.
- Docker image build succeeds on the bookworm-slim base.
- `docker compose config` validates.
- The container becomes healthy through `GET /health`.
- SQLite data survives container replacement when the host volume is preserved.
- README instructions cover deployment prerequisites and manual resend recovery.

## Final Checkpoint

- Every task in the initial implementation plan is complete and committed.
- Every phase log contains the required handoff information.
- No secrets are committed or printed by tests.
- Archived design documents remain untouched unless a user explicitly requested an archive update.
- A human has reviewed the MVP before internal rollout.
