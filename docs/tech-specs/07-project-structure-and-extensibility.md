# Project Structure And Extensibility

## Intended Layout

```text
src/
  main.ts
  app.module.ts
  health.controller.ts
  config/
    configuration.ts
  bridge/
    bridge.module.ts
    bridge.service.ts
    bridge-event.ts
    thread-store.ts
  flow/
    flow.module.ts
    flow.client.ts
  sources/
    gitea/
      gitea.module.ts
      gitea.controller.ts
      gitea-signature.guard.ts
      gitea-event.mapper.ts
      gitea-templates.ts
      gitea.types.ts
test/
  fixtures/gitea/*.json
  gitea-webhook.e2e-spec.ts
```

Additional focused test files may live beside their module or under `test/` according to the established scaffold, but production ownership boundaries remain as shown.

## Ownership Guidance

### Application root

- `main.ts`: bootstrap, raw-body support, listen port, and application lifecycle.
- `app.module.ts`: top-level module assembly only.
- `health.controller.ts`: unauthenticated `GET /health`.
- `config/configuration.ts`: environment parsing, defaults, and startup validation.

### Bridge

- `bridge-event.ts`: the source-neutral domain contract.
- `thread-store.ts`: SQLite connection, schema, cleanup, and focused storage operations.
- `bridge.service.ts`: serialized dispatch and orchestration.
- `bridge.module.ts`: exports the bridge entry point to source modules.

The bridge cannot import Gitea types or Flow request/response shapes.

### Flow

- `flow.client.ts`: post/comment requests, response parsing, timeouts, retries, and safe errors.
- `flow.module.ts`: configuration injection and export of the client boundary.

Flow API field names and authentication headers must not leak into the bridge or source modules.

### Gitea source

- `gitea.controller.ts`: endpoint, HTTP response behavior, mapper invocation, and bridge dispatch.
- `gitea-signature.guard.ts`: raw-body HMAC verification only.
- `gitea-event.mapper.ts`: supported-event recognition and `BridgeEvent` creation.
- `gitea-templates.ts`: all user-facing Flow text for Gitea events.
- `gitea.types.ts`: only payload fields required by the mapper and templates.
- `gitea.module.ts`: source-module assembly.

Do not place Flow calls or SQLite access in the Gitea source.

## Dependency Rules

Allowed:

```text
Gitea module -> Bridge module -> Flow module
Bridge module -> ThreadStore
Root module -> all feature modules
```

Forbidden:

- bridge importing a source;
- Flow importing bridge or source code;
- source controllers accessing SQLite directly;
- source adapters constructing Flow request bodies;
- Flow client interpreting Gitea events;
- duplicated dispatch or routing rules in controllers.

## Adding A Notification Source

For a future Jenkins source:

1. Create `src/sources/jenkins/` with its own module, controller, authentication, payload types, mapper, and templates.
2. Choose a stable, source-prefixed `threadKey`, for example `jenkins:{jobName}` when a job is the thread unit.
3. Choose a routing key that maps cleanly through `FLOW_PROJECT_MAP`.
4. Populate thread material even for comment events so lazy anchor creation remains possible.
5. Register the new source module in the root module.

Do not change bridge or Flow code merely to register another source.

If a source cannot be represented by the current `BridgeEvent`, update the source-of-truth specs and explicitly review the cross-source impact before changing the contract.

## Design Discipline

- Keep files focused on one documented responsibility.
- Prefer narrow constructor dependencies and module exports.
- Add shared utilities only for concrete cross-module duplication.
- Do not introduce a generic plugin system, dynamic adapter registry, queue abstraction, ORM repository layer, or transport abstraction for hypothetical future needs.
- Keep template wording centralized so copy changes do not require mapper or controller changes.
