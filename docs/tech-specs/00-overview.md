# Flow-Bridge Tech Specs Overview

`flow-bridge` is an internal NestJS service that receives selected Gitea webhooks and forwards them to Flow project posts and comments. One pull request or issue thread becomes one Flow post, and later review, comment, merge, close, or reopen events become comments on that post.

## Source Hierarchy

Use this order when implementation details conflict:

1. Current user instruction.
2. Files under `docs/tech-specs/`.
3. `docs/plans/initial-implementation-plan.md` for implementation order and dependencies.
4. Initial-build handoff logs under `docs/implementaion-logs/`.
5. Existing code and tests.
6. Older or archival documents.

Do not read `docs/etc/` unless the user explicitly asks. That directory contains the design inputs from which these implementation specs were organized, not the active implementation source of truth.

## Spec Reading Map

- Product goals, supported events, and non-goals: `01-product-scope.md`
- Runtime architecture and dependency direction: `02-architecture.md`
- Core event processing, idempotency, and SQLite: `03-bridge-core-and-storage.md`
- Gitea webhook authentication and mapping: `04-gitea-webhook.md`
- Flow API client contract: `05-flow-api-client.md`
- Configuration, errors, deployment, and operations: `06-configuration-and-operations.md`
- NestJS ownership and source extensibility: `07-project-structure-and-extensibility.md`
- Tests and MVP acceptance: `08-testing-and-mvp-acceptance.md`
- Risks and confirmed assumptions: `09-risks-and-confirmed-assumptions.md`

## Core Decisions

- Use Node.js 22 LTS, NestJS 11, and TypeScript 5.
- Run one application process that handles webhooks and calls Flow synchronously.
- Use SQLite through `better-sqlite3`, direct SQL, and no ORM or migration framework.
- Keep the dependency direction `sources -> bridge -> flow`.
- Model all source inputs as source-neutral `BridgeEvent` values.
- Preserve one Flow post per Gitea PR or issue thread; deliver later events as comments.
- Create a missing anchor post lazily when a supported comment event arrives first.
- Serialize dispatch globally to prevent duplicate anchors under concurrent delivery.
- Deduplicate deliveries by `(source, deliveryId)`.
- Verify Gitea requests with raw-body HMAC-SHA256.
- Use only Flow post creation and comment creation in MVP.
- Return 5xx when Flow delivery fails so operators can use Gitea's delivery log and manual resend.
- Persist SQLite data through a host-mounted Docker volume.
- Keep MVP operationally small: no message queue, horizontal scaling, management UI, or reverse Flow-to-Gitea synchronization.

## Initial Build Entry Point

Agents implementing the MVP start with `docs/plans/initial-implementation-plan.md`. Before each non-trivial task, read the routed specs above and `docs/implementaion-logs/README.md`, then follow the plan dependencies and checkpoints.
