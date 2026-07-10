# Bridge Core And Storage

## Bridge Event Contract

```ts
export interface BridgeEvent {
  source: string;
  deliveryId: string;
  routingKey: string;
  threadKey: string;
  kind: 'thread' | 'comment';
  thread: {
    title: string;
    body: string;
  };
  comment?: {
    body: string;
  };
}
```

Field meanings:

- `source`: adapter identifier such as `gitea`.
- `deliveryId`: source delivery identifier; `(source, deliveryId)` is the deduplication key.
- `routingKey`: input to Flow project selection. Gitea uses `owner/repo`.
- `threadKey`: globally unique source-prefixed identity for one Flow thread.
- `kind`: `thread` creates an anchor when missing; `comment` creates a comment after ensuring an anchor exists.
- `thread`: anchor material, required for both kinds so comment delivery can create a missing anchor lazily.
- `comment`: required when `kind === 'comment'` and absent for a thread event.

Source adapters create identifiers and presentation text. The bridge core treats the event as source-neutral data.

## Dispatch Contract

`BridgeService.dispatch(event)` performs this sequence inside the global serialized promise chain:

1. If `deliveries` contains `(event.source, event.deliveryId)`, return success without a Flow call.
2. Look up `event.threadKey` in `threads`.
3. For `kind === 'thread'`:
   - if a mapping exists, do nothing;
   - otherwise resolve the project, create the Flow post, and save the mapping.
4. For `kind === 'comment'`:
   - if no mapping exists, resolve the project, create the anchor post, and save the mapping;
   - create the Flow comment against the mapped post.
5. Record `(source, deliveryId)` only after every required Flow operation succeeds.
6. Propagate errors so the webhook request returns 5xx.

Project selection is:

```text
FLOW_PROJECT_MAP[event.routingKey] -> FLOW_DEFAULT_PROJECT_ID
```

Configuration validation must guarantee that the fallback project exists. Invalid project-map configuration is a startup error, not a per-delivery fallback.

## Serialization

NestJS can serve requests concurrently. If two first events for one thread arrive together, both could observe no mapping and create duplicate anchor posts. The MVP prevents this with one process-wide promise chain around complete dispatch operations.

Requirements:

- one failed operation must not permanently reject or break the chain;
- callers still receive the original operation result or failure;
- the next queued operation starts after the previous operation settles;
- no source adapter bypasses the serialized dispatch entry point.

Per-thread locks or distributed locks are not part of MVP.

## SQLite Store

The database file path is `DB_PATH`, defaulting to `./data/flow-bridge.db` outside the deployment-specific container configuration.

Initialize the schema at application startup with direct SQL:

```sql
CREATE TABLE IF NOT EXISTS threads (
  thread_key TEXT PRIMARY KEY,
  post_id    TEXT NOT NULL,
  project_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS deliveries (
  source      TEXT NOT NULL,
  delivery_id TEXT NOT NULL,
  received_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (source, delivery_id)
);
```

On startup, delete delivery rows older than 30 days. Thread mappings are not expired by the MVP.

The store boundary must support at least:

- lookup of a thread mapping by `threadKey`;
- insertion of a new mapping with `postId` and `projectId`;
- lookup of a delivery by `(source, deliveryId)`;
- insertion of a completed delivery;
- startup schema creation and old-delivery cleanup;
- clean close on application shutdown when required by the chosen provider lifecycle.

## Idempotency

- Repeated thread deliveries do not create another anchor when the thread mapping already exists.
- Repeated completed deliveries do not call Flow.
- A failed Flow operation does not create a delivery row, so manual resend retries the work.
- On the lazy path, the thread mapping is saved immediately after successful post creation and before comment creation. If comment creation then fails, resend uses the saved post and retries only the comment.

## Accepted External-Side-Effect Windows

SQLite cannot atomically commit with the external Flow API. The MVP accepts two process-crash windows:

- Flow comment succeeds, but the process exits before the delivery row is saved; resend can duplicate the comment.
- Flow anchor creation succeeds, but the process exits before the thread mapping is saved; resend can duplicate the anchor.

Do not add a queue, outbox, reconciliation job, or remote lookup solely to close these windows unless the product direction changes.

## Core Error Behavior

Store failures and Flow failures propagate to the controller as internal errors. Never record a delivery as complete when its required Flow effects are incomplete. Logs may include source, delivery ID, thread key, routing key, and redacted Flow error metadata, but never API keys or raw secrets.
