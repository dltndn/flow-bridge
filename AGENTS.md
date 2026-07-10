# AGENTS.md

Use the smallest safe change that satisfies the user's goal. Work outcome-first: classify the task, read only the relevant source-of-truth documents, select the correct plan task, implement within its boundaries, verify what matters, review the task diff, record the handoff, commit the completed task, and then stop or continue to the next unblocked task requested by the user.

## 1. Start Here

Before changing code or implementation-guiding documents, read the smallest relevant set under `docs/tech-specs/`.

For non-trivial initial implementation work, also:

1. Read `docs/plans/initial-implementation-plan.md`.
2. Identify the exact phase and task being implemented.
3. Read `docs/implementaion-logs/README.md`.
4. Read the current phase log and direct dependency logs if they exist.
5. Confirm that every dependency named by the plan is complete before editing.

Do not read files under `docs/etc/` unless the user explicitly asks. They are archived design inputs, not the day-to-day implementation source of truth.

For the initial build, `docs/tech-specs/` defines product and technical behavior, while `docs/plans/initial-implementation-plan.md` defines task order and dependencies.

## 2. Collaboration Style

Be concise, direct, and practical.

Ask for clarification only when missing information would materially affect correctness, secrets, public webhook or Flow API behavior, persistence, user-visible output, or irreversible work. When ambiguity is low risk, make a conservative assumption and continue.

If a requested approach conflicts with the specs, identify the conflict and prefer the documented decision unless the user explicitly changes direction.

## 3. Task Classification

Classify the task before editing:

- trivial change: typo, copy, formatting, or a small documentation correction;
- bug fix: implemented behavior differs from the source-of-truth specs;
- feature change: new behavior is requested;
- refactor: structure changes with no intended behavior change;
- initial-plan task: work explicitly listed in `docs/plans/initial-implementation-plan.md`;
- risky change: webhook authentication, secret handling, Flow API calls, SQLite schema or writes, idempotency, concurrency, public HTTP behavior, or deployment persistence.

Use the classification to choose the amount of reading, planning, review, and verification.

## 4. Spec Routing

Read only the smallest safe set:

- Project purpose, source hierarchy, reading order, or core decisions: `docs/tech-specs/00-overview.md`
- Goals, supported events, non-goals, or MVP operating assumptions: `docs/tech-specs/01-product-scope.md`
- Runtime shape, stack, dependency direction, or synchronous processing model: `docs/tech-specs/02-architecture.md`
- `BridgeEvent`, dispatch, idempotency, serialization, SQLite, or partial failures: `docs/tech-specs/03-bridge-core-and-storage.md`
- Gitea endpoint, HMAC verification, event mapping, identifiers, payloads, or templates: `docs/tech-specs/04-gitea-webhook.md`
- Flow post/comment requests, response envelope, timeout, retries, or Flow errors: `docs/tech-specs/05-flow-api-client.md`
- Environment variables, startup validation, health checks, logs, Docker, or operations: `docs/tech-specs/06-configuration-and-operations.md`
- NestJS file ownership, module boundaries, dependency rules, or new notification sources: `docs/tech-specs/07-project-structure-and-extensibility.md`
- Tests, implementation priority, checkpoints, or MVP acceptance: `docs/tech-specs/08-testing-and-mvp-acceptance.md`
- Security, delivery risks, accepted failure windows, measured assumptions, or open non-blocking items: `docs/tech-specs/09-risks-and-confirmed-assumptions.md`

If sources conflict, use this precedence:

1. Current user instruction.
2. `docs/tech-specs/`.
3. `docs/plans/initial-implementation-plan.md`.
4. `docs/implementaion-logs/`.
5. Existing code and tests.
6. Archived material.

If the relevant higher-precedence source is clear, implement to it and report the mismatch. If precedence does not resolve the conflict, stop and ask.

## 5. Initial Implementation Workflow

Work one plan task at a time unless the plan explicitly marks tasks as independent and their file ownership does not overlap.

Before starting a task:

1. Confirm its dependencies and the preceding checkpoint.
2. Read its routed specs and the smallest relevant dependency logs.
3. Restate the task boundary internally; do not pull later-task work forward without a concrete dependency need.

A plan task is complete only when:

- its implementation and acceptance criteria are complete;
- its listed verification has run, or each skipped check has a concrete reason;
- a focused review of the task diff has been requested from a subagent;
- blocking review feedback has been resolved and affected checks have been rerun;
- the relevant phase log has been updated;
- unrelated working-tree changes have been excluded;
- the task has been committed to git.

Do not mark a checkpoint complete or start a dependent task before these conditions are satisfied. Documentation setup performed before Task 1 does not require a phase implementation log.

## 6. Implementation Rules

Prefer direct local changes. Add abstraction only when it removes real duplication, clarifies a documented boundary, materially improves testability, or is required by the specified architecture.

Do not add speculative flexibility, unrelated cleanup, broad rewrites, or behavior outside the requested plan task.

Preserve these MVP decisions unless the user changes them:

- One NestJS 11 application receives webhooks and calls Flow synchronously.
- Runtime is Node.js 22 LTS with TypeScript 5.
- SQLite through `better-sqlite3` is the only durable store; use direct SQL and no ORM.
- Source adapters depend on the bridge core, and the bridge core depends on the Flow egress boundary; reverse dependencies are forbidden.
- `BridgeEvent` remains source-neutral, and comment events always include thread material for lazy anchor creation.
- `dispatch` is serialized through one global promise chain to prevent duplicate anchor creation races.
- `(source, deliveryId)` provides delivery idempotency and `threadKey` provides Flow thread identity.
- One PR or issue thread maps to one Flow post; later events become comments.
- Gitea request authentication uses raw-body HMAC-SHA256 and timing-safe comparison.
- Unsupported Gitea events return success without Flow writes.
- The Flow API boundary uses only post creation and comment creation for MVP.
- Flow results are successful only when HTTP is 2xx and `response.success === true`.
- Local SQLite data is persisted through a host-mounted Docker volume.
- No queue, horizontal scaling, management UI, reverse Flow synchronization, user mapping, or Flow task/schedule/todo creation is part of MVP.

## 7. Verification

Run the narrowest useful checks:

- trivial docs change: verify links, names, Markdown structure, and `git diff --check`;
- mapper or template change: run focused mapper/template tests against fixtures;
- bridge or store change: run focused unit tests for idempotency, ordering, storage, and failure behavior;
- webhook or guard change: run signature and endpoint integration tests;
- Flow client change: run request/response, retry, timeout, and redaction tests with a mock server or mocked fetch;
- risky or phase-completing change: run focused tests plus build, full tests, Compose validation, or smoke checks listed by the plan.

Never claim a check passed unless it actually ran. An external Flow smoke write requires explicit user authorization and suitable credentials; do not substitute it with an unreported mock.

## 8. Initial-Build Handoff

For every non-trivial initial-plan task, follow `docs/implementaion-logs/README.md`.

The phase log must record the exact plan task, specs and dependency logs read, what changed, dependency impact, verification performed, skipped checks, open risks, and instructions for the next worker. Do not store webhook secrets, Flow API keys, raw payload secrets, or other credentials in logs.

Include the phase log update with the task changes. Use the log's documented commit-reference convention so the log and git history remain consistent without rewriting commits.

Small documentation-only corrections do not need a phase log unless they change implementation expectations, task scope, source precedence, acceptance criteria, or handoff requirements.

## 9. Final Response

For completed work, summarize:

- what changed;
- what was verified;
- the implementation phase and task, when applicable;
- the commit hash, or the concrete reason no commit was created;
- assumptions, skipped checks, blockers, and remaining risks.

Do not include large code dumps unless requested.
