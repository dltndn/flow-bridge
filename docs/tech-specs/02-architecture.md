# Architecture

## Technology Stack

| Area | Decision | Rationale |
| --- | --- | --- |
| Runtime | Node.js 22 LTS | Project runtime baseline |
| Framework | NestJS 11 with TypeScript 5 | Required application framework |
| Persistence | SQLite with `better-sqlite3` | Two-table, single-process local state; synchronous calls keep the implementation small |
| SQL access | Direct SQL | An ORM and migration framework add no value for the fixed MVP schema |
| HTTP client | Built-in `fetch` | Flow usage requires only two POST operations |
| Configuration | `@nestjs/config` and environment variables | Central startup validation and deployment configuration |
| Tests | Jest and `supertest` | Nest-compatible unit and HTTP integration testing |
| Deployment | Docker using `node:22-bookworm-slim` | Avoid common `better-sqlite3` native build problems under Alpine/musl |

## Runtime Shape

```text
                 Sources                    Core                 Egress

Gitea webhook -> GiteaController -> BridgeService -> FlowClient -> Flow API
                 signature check    deduplication
                 event mapping      thread lookup/create
                                    ThreadStore (SQLite)

Future source -> SourceController -> BridgeService -> FlowClient -> Flow API
```

One NestJS application owns the source adapters, bridge orchestration, Flow client, SQLite store, health route, and startup configuration.

## Layer Responsibilities

### Sources

Each source is one NestJS module under `src/sources/<name>/`. It owns:

- webhook routes;
- source-specific request authentication;
- payload validation and parsing;
- conversion to `BridgeEvent`;
- source-specific user-facing message templates.

### Bridge Core

The bridge core owns:

- delivery deduplication;
- Flow thread lookup and lazy creation;
- routing-key to Flow-project selection;
- serialized dispatch;
- the source-neutral `BridgeEvent` contract;
- SQLite thread and delivery state.

It must not import or interpret Gitea payload types.

### Flow Egress

The Flow layer owns:

- Flow URLs and field names;
- API-key authentication;
- request and response envelopes;
- timeout and retry policy;
- Flow-specific errors.

No other module calls the Flow HTTP API directly.

## Dependency Direction

The only allowed direction is:

```text
sources -> bridge -> flow
```

The bridge core cannot depend on source modules. The Flow module cannot depend on the bridge or a source. Shared contracts should remain at the narrowest owning boundary rather than introducing a broad common module.

## Processing Model

Webhook processing is synchronous. The request remains open while the service validates the webhook, maps the event, checks local state, calls Flow, and records successful delivery.

This is deliberate:

- each request makes at most two Flow calls, one post followed by one comment on the lazy-creation path;
- Gitea records 5xx deliveries and supports manual resend;
- the internal traffic volume does not justify a queue or worker;
- synchronous failure gives operators a direct delivery record.

Within the process, `BridgeService.dispatch` runs through one global promise chain. This serializes all supported delivery work and prevents two requests from simultaneously observing a missing thread and creating two anchor posts.

## Runtime Boundaries

- One application instance is the supported MVP topology.
- SQLite is local to that instance and stored on a persistent mounted volume.
- The global dispatch chain is process-local; multiple instances would not share its lock or state safely.
- Gitea request raw bodies must remain available for signature verification.
- Flow calls are external side effects and cannot participate in the SQLite transaction boundary.

## Main Flows

### Thread event

1. Authenticate and map the webhook.
2. Ignore a previously recorded delivery.
3. Resolve the Flow project.
4. Create the anchor only when no thread mapping exists.
5. Save the thread mapping.
6. Record the successful delivery.

### Comment event

1. Authenticate and map the webhook.
2. Ignore a previously recorded delivery.
3. Create and persist an anchor first when no thread mapping exists.
4. Create the Flow comment.
5. Record the successful delivery.

Unsupported events stop after mapping and return success without entering bridge dispatch.
