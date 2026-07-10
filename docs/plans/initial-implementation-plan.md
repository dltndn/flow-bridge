# Implementation Plan: Flow-Bridge MVP

## Overview

Build `flow-bridge` as one NestJS application that receives selected Gitea webhooks, converts them to source-neutral bridge events, persists thread and delivery state in SQLite, and synchronously creates Flow posts or comments.

This plan is based on `docs/tech-specs/00-overview.md` through `docs/tech-specs/09-risks-and-confirmed-assumptions.md`. It intentionally excludes queues, horizontal scaling, a management UI, reverse Flow synchronization, user mapping, Flow tasks/schedules/todos, issue lifecycle events, and PR synchronization events.

## Source Hierarchy

When implementation sources conflict, follow:

1. Current user instruction.
2. `docs/tech-specs/`.
3. This initial implementation plan.
4. `docs/implementaion-logs/`.
5. Existing code and tests.
6. Archived material.

Do not silently implement a lower-precedence conflict. Follow a clear higher-precedence decision and record the mismatch in the relevant phase log; stop and ask when precedence does not resolve it.

## Architecture Decisions

- Use Node.js 22 LTS, NestJS 11, and TypeScript 5.
- Use one synchronous application process and a global promise-chain dispatcher.
- Use SQLite through `better-sqlite3`, direct SQL, and startup schema initialization.
- Keep the dependency direction `sources -> bridge -> flow`.
- Authenticate Gitea with raw-body HMAC-SHA256.
- Use only Flow post creation and comment creation.
- Persist the SQLite file through a Docker host volume.
- Treat failed final Flow delivery as a webhook 500 so Gitea manual resend remains the recovery mechanism.

## Dependency Graph

```text
Task 1 Runtime scaffold
  ├─> Task 2 Flow client ─────┐
  └─> Task 3 SQLite store ────┼─> Task 4 Bridge core
                              └─> Task 5 Gitea auth and mapper
                                      └─> Task 6 Webhook integration
                                              └─> Task 7 Cross-module tests
                                                      └─> Task 8 Packaging and README
                                                              └─> Task 9 MVP acceptance
```

Task 5 also depends on Task 4 because the mapper returns the finalized `BridgeEvent` contract.

## Task Completion Policy

Every task is complete only when all of the following are true:

- implementation work is finished within the task boundary;
- every acceptance criterion is satisfied;
- listed verification has run, or each skipped check has a concrete recorded reason;
- a subagent has reviewed the focused task diff;
- blocking review feedback has been resolved and affected checks have been rerun;
- the relevant phase log under `docs/implementaion-logs/` has been updated;
- task and checkpoint checkboxes are updated only after the evidence exists;
- the task changes and phase-log entry are committed to git.

Do not start a dependent task before this policy is satisfied. Use the commit-reference convention from `docs/implementaion-logs/README.md`; do not rewrite a task commit merely to insert its own hash into its log entry.

## Phase 1: Runtime, Flow, And Storage Foundation

### Task 1: Scaffold Runtime, Configuration, And Health

**Description:** Create the NestJS runtime baseline, package scripts, strict TypeScript configuration, raw-body bootstrap, validated environment configuration, and unauthenticated health endpoint.

**Acceptance criteria:**

- [ ] Runtime targets Node.js 22 LTS, NestJS 11, and TypeScript 5.
- [ ] `main.ts` enables raw request bodies and listens on configured `PORT` with default `3000`.
- [ ] `GET /health` returns 200 without authentication.
- [ ] Configuration loads through `@nestjs/config` and fails startup for missing required values.
- [ ] `FLOW_PROJECT_MAP` is validated as a JSON object of string keys and string project IDs.
- [ ] `DATA_DIR` and `DB_PATH` remain distinct host/application concepts.
- [ ] `.env.example` contains every documented variable with placeholders and no secrets.
- [ ] Package scripts provide development start, build, and test commands.

**Verification:**

- [ ] Dependency installation succeeds.
- [ ] `npm run build` succeeds.
- [ ] Focused configuration tests cover required values, malformed map JSON, and defaults.
- [ ] HTTP smoke test confirms `GET /health` returns 200.
- [ ] Secret scan of tracked examples finds no real credential value.

**Dependencies:** None

**Specs:**

- `docs/tech-specs/00-overview.md`
- `docs/tech-specs/02-architecture.md`
- `docs/tech-specs/06-configuration-and-operations.md`
- `docs/tech-specs/07-project-structure-and-extensibility.md`
- `docs/tech-specs/09-risks-and-confirmed-assumptions.md`

**Likely files:**

- `package.json`
- `tsconfig.json`
- `nest-cli.json`
- `src/main.ts`
- `src/app.module.ts`
- `src/health.controller.ts`
- `src/config/configuration.ts`
- `.env.example`
- focused configuration and health tests

**Review focus:** startup failure behavior, raw-body availability, secret handling, and version alignment.

**Estimated scope:** Large, approximately 7-10 production/configuration files plus focused tests.

### Task 2: Implement The Flow Client

**Description:** Implement the narrow Flow egress boundary for post and comment creation using built-in `fetch`, strict response-envelope validation, per-attempt timeout, bounded retry, and safe errors.

**Acceptance criteria:**

- [ ] `createPost(projectId, title, body)` sends only `title` and `contents` to the documented post endpoint.
- [ ] `createComment(postId, body)` sends only `contents` to the documented comment endpoint.
- [ ] Requests include `Content-Type` and `x-flow-api-key` headers.
- [ ] A call succeeds only for HTTP 2xx with `response.success === true`.
- [ ] Post creation returns `response.data.postId` through `FlowPostRef`.
- [ ] Each attempt times out after 10 seconds.
- [ ] HTTP 429 and 5xx wait one second and retry once.
- [ ] Other 4xx responses do not retry.
- [ ] 403 errors include the project-membership hint.
- [ ] Errors and logs never contain the Flow API key.

**Verification:**

- [ ] Unit tests cover exact paths, headers, and minimal bodies.
- [ ] Tests cover post ID extraction and successful comment validation.
- [ ] Tests reject 2xx envelopes with `success !== true` and malformed envelopes.
- [ ] Fake timers or an equivalent technique verify the one-second retry without slowing the suite.
- [ ] Tests cover 429, 5xx, non-retryable 4xx, timeout, and redaction.
- [ ] A real Flow write is not performed without explicit user authorization.

**Dependencies:** Task 1

**Specs:**

- `docs/tech-specs/05-flow-api-client.md`
- `docs/tech-specs/06-configuration-and-operations.md`
- `docs/tech-specs/09-risks-and-confirmed-assumptions.md`

**Likely files:**

- `src/flow/flow.module.ts`
- `src/flow/flow.client.ts`
- `src/flow/flow.client.spec.ts`

**Review focus:** response validation, retry count, timeout reset per attempt, and credential redaction.

**Estimated scope:** Medium, approximately 3-4 files.

### Task 3: Implement SQLite Thread And Delivery Storage

**Description:** Add the direct-SQL `better-sqlite3` store for thread mappings and completed deliveries, including startup initialization and 30-day delivery cleanup.

**Acceptance criteria:**

- [ ] Startup creates `threads` and `deliveries` with the exact documented columns and primary keys.
- [ ] The store can find and insert thread mappings.
- [ ] The store can find and insert completed deliveries by `(source, deliveryId)`.
- [ ] Startup removes delivery rows older than 30 days.
- [ ] Thread rows are not expired.
- [ ] Database path comes from validated `DB_PATH`.
- [ ] Tests can use isolated temporary or in-memory SQLite without touching runtime data.

**Verification:**

- [ ] Store tests cover schema creation from an empty database.
- [ ] Tests cover thread and delivery lookup/insert behavior.
- [ ] Tests confirm primary-key duplicate behavior.
- [ ] A time-controlled test verifies 30-day cleanup while preserving recent deliveries and all threads.
- [ ] `npm run build` succeeds.

**Dependencies:** Task 1

**Specs:**

- `docs/tech-specs/03-bridge-core-and-storage.md`
- `docs/tech-specs/06-configuration-and-operations.md`
- `docs/tech-specs/09-risks-and-confirmed-assumptions.md`

**Likely files:**

- `src/bridge/thread-store.ts`
- `src/bridge/bridge.module.ts`
- `src/bridge/thread-store.spec.ts`

**Review focus:** exact schema, cleanup boundary, resource lifecycle, and test isolation.

**Estimated scope:** Medium, approximately 3-4 files.

### Checkpoint: Foundation

- [ ] Tasks 1-3 satisfy the task completion policy and have commits.
- [ ] `npm run build` passes.
- [ ] Flow client tests pass without external writes.
- [ ] Store tests pass against isolated SQLite.
- [ ] Configuration examples contain no secrets.

## Phase 2: Bridge Core And Gitea Integration

### Task 4: Implement Bridge Events And Serialized Dispatch

**Description:** Add the source-neutral `BridgeEvent` contract and implement globally serialized dispatch, project routing, thread lazy creation, delivery idempotency, and failure semantics.

**Acceptance criteria:**

- [ ] `BridgeEvent` matches the source-of-truth contract and requires thread material for comment events.
- [ ] Project resolution uses the map first and the default second.
- [ ] A new thread creates and persists one anchor.
- [ ] A repeated thread event with an existing mapping performs no Flow write.
- [ ] A comment with an existing mapping creates only a comment.
- [ ] A comment without a mapping creates and stores the anchor before creating the comment.
- [ ] A completed duplicate delivery performs no Flow write.
- [ ] Delivery completion is stored only after all required Flow work succeeds.
- [ ] Dispatch operations execute through one global promise chain.
- [ ] A rejected operation does not break later queued operations.

**Verification:**

- [ ] Unit tests use mocked Flow and isolated SQLite.
- [ ] Tests cover new thread, repeated thread, existing-thread comment, lazy creation, and duplicate delivery.
- [ ] Tests cover post failure, comment failure, and no delivery record after failure.
- [ ] Lazy-path comment failure test confirms the saved anchor is reused on resend.
- [ ] Deferred promises or equivalent controls prove serialized call ordering.
- [ ] A failure-followed-by-success test proves queue recovery.

**Dependencies:** Tasks 2 and 3; Foundation checkpoint complete.

**Specs:**

- `docs/tech-specs/02-architecture.md`
- `docs/tech-specs/03-bridge-core-and-storage.md`
- `docs/tech-specs/05-flow-api-client.md`
- `docs/tech-specs/09-risks-and-confirmed-assumptions.md`

**Likely files:**

- `src/bridge/bridge-event.ts`
- `src/bridge/bridge.service.ts`
- `src/bridge/bridge.module.ts`
- `src/bridge/bridge.service.spec.ts`

**Review focus:** side-effect order, delivery-record timing, promise-chain recovery, and source neutrality.

**Estimated scope:** Medium, approximately 4-5 files.

### Task 5: Implement Gitea Signature Verification And Mapping

**Description:** Implement raw-body HMAC verification, minimal Gitea payload types, payload-based event recognition, stable identifiers, and validation against measured fixtures.

**Acceptance criteria:**

- [ ] Guard reads `X-Gitea-Signature` and verifies HMAC-SHA256 over the raw body.
- [ ] Missing, malformed, length-mismatched, or incorrect signatures produce 401 without throwing internal errors.
- [ ] Mapper evaluates the documented conditions in order.
- [ ] Unsupported events return `null`.
- [ ] Supported-looking payloads missing required data fail validation.
- [ ] Thread key is `gitea:{repository.full_name}:{number}` without issue/PR type.
- [ ] Routing key is `repository.full_name`.
- [ ] Delivery ID uses `X-Gitea-Delivery` or deterministic raw-body SHA-256 fallback.
- [ ] Payload types declare only fields used by mapping or templates.
- [ ] Measured fixtures cover every available supported case without being rewritten to match the implementation.

**Verification:**

- [ ] Guard tests cover valid, missing, malformed, wrong-length, and incorrect signatures.
- [ ] Mapper fixture tests cover opened, reopened, merged, unmerged close, reviewer request, all review types, general comment, and unsupported events available in fixtures.
- [ ] Tests confirm PR and issue-shaped comment inputs share the number-based key rule.
- [ ] Tests confirm header event names are not required for classification.
- [ ] Logs and test output expose no webhook secret.

**Dependencies:** Tasks 1 and 4.

**Specs:**

- `docs/tech-specs/04-gitea-webhook.md`
- `docs/tech-specs/09-risks-and-confirmed-assumptions.md`

**Likely files:**

- `src/sources/gitea/gitea-signature.guard.ts`
- `src/sources/gitea/gitea-event.mapper.ts`
- `src/sources/gitea/gitea.types.ts`
- focused guard and mapper tests
- existing `test/fixtures/gitea/*.json`

**Review focus:** raw bytes, timing-safe comparison safety, rule ordering, malformed-versus-unsupported distinction, and identifier stability.

**Estimated scope:** Medium to large, approximately 5-7 files plus existing fixtures.

### Task 6: Add Templates And Integrate The Gitea Webhook

**Description:** Implement centralized Gitea templates, the webhook controller and source module, and application assembly through the bridge service.

**Acceptance criteria:**

- [ ] Every supported event uses the exact documented template.
- [ ] Full name falls back to login when empty.
- [ ] Optional empty body or review content is omitted.
- [ ] PR body excerpts, comment excerpts, final title limits, and final content limits are enforced.
- [ ] Template output remains readable as plain text with visible URLs.
- [ ] `POST /webhooks/gitea` is protected by the signature guard.
- [ ] Ignored mapper results return 200 without bridge dispatch.
- [ ] Valid mapped events dispatch once and return 2xx on success.
- [ ] Malformed supported payloads return 400.
- [ ] Bridge or final Flow failure returns 500.
- [ ] Source, bridge, and Flow module dependencies follow the documented direction.

**Verification:**

- [ ] Template tests cover every event, empty optional fields, name fallback, and length boundaries.
- [ ] Controller tests cover ignored, malformed, successful, and failing dispatch results.
- [ ] Module compilation test confirms dependencies resolve without circular imports.
- [ ] `npm run build` succeeds.

**Dependencies:** Tasks 4 and 5.

**Specs:**

- `docs/tech-specs/01-product-scope.md`
- `docs/tech-specs/02-architecture.md`
- `docs/tech-specs/04-gitea-webhook.md`
- `docs/tech-specs/06-configuration-and-operations.md`
- `docs/tech-specs/07-project-structure-and-extensibility.md`

**Likely files:**

- `src/sources/gitea/gitea-templates.ts`
- `src/sources/gitea/gitea.controller.ts`
- `src/sources/gitea/gitea.module.ts`
- `src/app.module.ts`
- focused template and controller tests

**Review focus:** exact copy, truncation after composition, controller status behavior, and dependency direction.

**Estimated scope:** Medium to large, approximately 5-7 files.

### Checkpoint: Integrated Webhook

- [ ] Tasks 4-6 satisfy the task completion policy and have commits.
- [ ] Mapper and template fixture tests pass.
- [ ] Bridge serialization and failure tests pass.
- [ ] Valid signed requests reach mocked Flow through the complete module graph.
- [ ] Invalid signatures and unsupported events cause no Flow writes.
- [ ] `npm run build` passes.

## Phase 3: Verification, Packaging, And Acceptance

### Task 7: Complete Cross-Module Unit And End-To-End Tests

**Description:** Close the remaining contract gaps with focused tests across signature verification, mapping, dispatch, persistence, Flow failure, and HTTP response behavior.

**Acceptance criteria:**

- [ ] End-to-end test covers a valid signed supported event.
- [ ] End-to-end test covers invalid signature rejection.
- [ ] End-to-end test covers unsupported event acknowledgement with no Flow write.
- [ ] End-to-end lazy-creation test proves create-post precedes create-comment.
- [ ] Duplicate resend test proves no repeated Flow side effect after completion.
- [ ] Final Flow failure returns 500 and a subsequent resend can succeed.
- [ ] Tests use isolated SQLite and mocked Flow egress.
- [ ] No test depends on a real Flow credential or network call.

**Verification:**

- [ ] Focused end-to-end suite passes.
- [ ] Full `npm test` passes.
- [ ] `npm run build` passes.
- [ ] Test output and fixtures are checked for accidental secrets.

**Dependencies:** Task 6; Integrated Webhook checkpoint complete.

**Specs:**

- `docs/tech-specs/03-bridge-core-and-storage.md`
- `docs/tech-specs/04-gitea-webhook.md`
- `docs/tech-specs/05-flow-api-client.md`
- `docs/tech-specs/08-testing-and-mvp-acceptance.md`
- `docs/tech-specs/09-risks-and-confirmed-assumptions.md`

**Likely files:**

- `test/gitea-webhook.e2e-spec.ts`
- focused test helpers for isolated configuration, SQLite, and mocked Flow
- existing unit tests only where a missing boundary case is identified

**Review focus:** test realism, side-effect ordering, isolation, and absence of behavior invented only to satisfy tests.

**Estimated scope:** Medium, approximately 2-5 test files.

### Task 8: Add Docker Packaging, Compose, And README

**Description:** Package the verified application for internal deployment and document setup, configuration, Gitea webhook registration, Flow membership, local development, recovery, and tests.

**Acceptance criteria:**

- [ ] Multi-stage Dockerfile uses a Node 22 bookworm-slim base.
- [ ] Runtime image contains the native dependencies needed by `better-sqlite3` without using Alpine.
- [ ] Compose injects configuration, publishes the application port, mounts `${DATA_DIR:-./data}` at `/app/data`, and health-checks `GET /health`.
- [ ] `.dockerignore` excludes dependencies, build output, local data, secrets, and unrelated development artifacts.
- [ ] README explains prerequisites, `.env` setup, local run, Docker run, tests, health check, and data persistence.
- [ ] README documents organization-level Gitea webhook configuration and the shared secret.
- [ ] README documents Flow API key owner project membership and visible author attribution.
- [ ] README documents 500/manual-resend recovery and accepted crash windows at an operator-appropriate level.
- [ ] No real credentials or internal secret values appear in tracked files.

**Verification:**

- [ ] `docker compose config` succeeds with safe test values.
- [ ] Docker image builds.
- [ ] Compose starts the service and the health check becomes healthy.
- [ ] SQLite file is created on the mounted host path.
- [ ] Restart or container replacement preserves the database file.
- [ ] README commands, paths, and relative links are checked.
- [ ] `git diff --check` passes.

**Dependencies:** Task 7.

**Specs:**

- `docs/tech-specs/01-product-scope.md`
- `docs/tech-specs/02-architecture.md`
- `docs/tech-specs/06-configuration-and-operations.md`
- `docs/tech-specs/08-testing-and-mvp-acceptance.md`
- `docs/tech-specs/09-risks-and-confirmed-assumptions.md`

**Likely files:**

- `Dockerfile`
- `docker-compose.yml`
- `.dockerignore`
- `.env.example`
- `README.md`

**Review focus:** native module compatibility, volume paths, secrets, health-check behavior, and operator clarity.

**Estimated scope:** Medium, approximately 5 files.

### Task 9: Run MVP Acceptance

**Description:** Execute the complete automated and container acceptance workflow, optionally perform an explicitly authorized real Flow smoke write, and record rollout blockers or accepted skipped checks.

**Acceptance criteria:**

- [ ] All criteria in `docs/tech-specs/08-testing-and-mvp-acceptance.md` are checked against evidence.
- [ ] Full tests and build pass from a clean dependency state.
- [ ] Compose starts from an empty test data directory and becomes healthy.
- [ ] Supported signed fixture deliveries create the expected mocked post/comment sequence.
- [ ] Duplicate, unsupported, malformed, invalid-signature, and Flow-failure paths behave as specified.
- [ ] Persistent SQLite survives container replacement.
- [ ] Secrets are absent from tracked content, logs, and test output.
- [ ] A real Flow post/comment smoke test is run only when the user explicitly authorizes the external writes and supplies suitable runtime access.
- [ ] Any skipped real Flow or internal Gitea network check is recorded with its reason and rollout implication.
- [ ] Human review approves the MVP before internal rollout.

**Verification:**

- [ ] `npm test`.
- [ ] `npm run build`.
- [ ] `docker compose config`.
- [ ] Docker image build.
- [ ] Compose health and persistence smoke checks.
- [ ] Final tracked-secret scan.
- [ ] Manual acceptance checklist recorded in the Phase 3 implementation log.

**Dependencies:** Tasks 1-8.

**Specs:** All files under `docs/tech-specs/`, with `08-testing-and-mvp-acceptance.md` as the checklist index.

**Likely files:**

- `docs/implementaion-logs/phase-3-verification-packaging-and-acceptance.md`
- targeted fixes only if acceptance exposes a spec violation

**Review focus:** evidence quality, unreported skipped checks, credential safety, and accidental scope expansion during final fixes.

**Estimated scope:** Small when passing; larger issues return to the owning task rather than being hidden inside acceptance.

### Checkpoint: Complete MVP

- [ ] Tasks 1-9 satisfy the task completion policy and have commits.
- [ ] All automated tests and build checks pass.
- [ ] Docker Compose health and persistence checks pass.
- [ ] Every skipped external/manual check has a concrete reason and rollout implication.
- [ ] No tracked or logged secrets are found.
- [ ] Human review approves internal rollout.

## Parallelization Notes

- Task 1 is the common foundation and remains first.
- Tasks 2 and 3 may run in parallel after Task 1 because they own separate modules and contracts.
- Task 4 waits for both Tasks 2 and 3.
- Task 5 waits for Task 4 so it targets the final `BridgeEvent` contract.
- Tasks 6-9 remain sequential because each validates or packages the integrated output of the previous task.
- Parallel work must use distinct file ownership and must not bypass task-level review, logging, or commit rules.

## Risks And Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Raw-body parsing is configured incorrectly | Valid Gitea requests fail authentication | Make raw-body availability part of Task 1 and guard integration tests |
| Flow API envelope is treated as ordinary JSON success | Application records failed Flow calls as complete | Require HTTP and envelope success, with malformed-envelope tests |
| Concurrent first deliveries create duplicate anchors | Flow conversation splits | Serialize complete dispatch operations and test with controlled concurrency |
| Delivery is recorded before Flow side effects finish | Manual resend cannot recover missing content | Record delivery only after required Flow calls succeed |
| SQLite lives only in the container layer | Thread mappings disappear on redeploy | Verify host volume persistence in Tasks 8 and 9 |
| Real secrets enter fixtures or logs | Credential exposure | Use placeholders, redaction tests, and tracked-secret scans |
| Unmeasured payload differs from assumption | One event maps incorrectly | Preserve non-blocking assumptions explicitly and update spec plus fixture when measured |

## Resolved Implementation Decisions

- Use direct `better-sqlite3` access; do not add an ORM or migration tool.
- Use a single global promise chain; do not add per-thread or distributed locks.
- Use built-in `fetch`; do not add a separate HTTP client library for MVP.
- Classify Gitea events from payloads, not version-sensitive event-name headers.
- Keep Gitea templates in one module and keep Flow field mapping in one client.
- Tests use Jest, `supertest`, mocked Flow, and isolated SQLite.
- External Flow writes are manual acceptance actions requiring explicit user authorization.

## Plan Verification Checklist

- [x] Every task has acceptance criteria.
- [x] Every task has verification steps.
- [x] Dependencies and checkpoints are explicit.
- [x] Every task lists routed specs and likely files.
- [x] Review focus and estimated scope are stated.
- [x] The plan covers every finalized implementation and test area.
- [ ] Human has reviewed and approved this written implementation plan.
