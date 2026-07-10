# Configuration And Operations

## Environment Variables

Load configuration through `@nestjs/config`. Missing required values, malformed JSON, or invalid value shapes must fail at startup.

| Variable | Required | Default | Purpose |
| --- | ---: | --- | --- |
| `PORT` | No | `3000` | HTTP listen port |
| `GITEA_WEBHOOK_SECRET` | Yes | none | HMAC key shared with the Gitea webhook |
| `FLOW_API_KEY` | Yes | none | Personal Flow API key |
| `FLOW_BASE_URL` | No | `https://api.flow.team` | Flow API base URL |
| `FLOW_DEFAULT_PROJECT_ID` | Yes | none | Fallback Flow project for unmapped routing keys |
| `FLOW_PROJECT_MAP` | No | none | JSON object mapping routing keys to project IDs, for example `{"team/backend":"1234"}` |
| `DATA_DIR` | No | `./data` | Host-side directory mounted into the container |
| `DB_PATH` | No | `./data/flow-bridge.db` | SQLite file path as seen by the application |

Validate at least:

- required secrets and project ID are non-empty;
- `FLOW_PROJECT_MAP`, when present, parses as a JSON object with string routing keys and string project IDs;
- `PORT` is a usable port number;
- application startup can initialize the directory and SQLite file location it is configured to use.

Include `.env.example` with placeholders only. Never commit real webhook secrets or Flow API keys.

## Project Routing

For each event:

1. Look up `event.routingKey` in `FLOW_PROJECT_MAP`.
2. Use the mapped Flow project when present.
3. Otherwise use `FLOW_DEFAULT_PROJECT_ID`.

The Flow API key belongs to an operator's personal account. Before deployment, that account must participate in the default project and every project named by the map. The service does not create or manage a bot account.

## HTTP And Logging Policy

| Situation | HTTP response | Log level |
| --- | ---: | --- |
| Missing or invalid Gitea signature | 401 | warn |
| Unsupported event or action | 200 | debug |
| Duplicate completed delivery | 200 | debug |
| Supported payload missing required fields | 400 | warn |
| Final Flow API failure | 500 | error |
| Store or unexpected internal failure | 500 | error |

Flow failure logs may include the safe Flow error code and message, source, delivery ID, thread key, routing key, operation, and HTTP status. Redact credentials and avoid logging entire webhook bodies.

Returning 500 for a final Flow failure is intentional. Gitea keeps a failed delivery entry, and an operator can correct the cause and manually resend it.

## Health Check

Expose `GET /health` and return 200 while the application is running. Docker Compose uses this route for its health check. The route does not require authentication.

The MVP does not define deep health checks against Flow; an external dependency outage should remain visible through failed webhook delivery rather than making the container continuously unhealthy.

## Local Development

Expected commands after scaffolding:

```sh
npm install
npm run start:dev
npm test
npm run build
```

Local configuration must provide the required secrets and project ID through an untracked environment file or shell environment. Tests should use isolated temporary or in-memory storage and mock Flow calls unless an explicit manual smoke test is authorized.

## Docker Deployment

Use a multi-stage Dockerfile based on `node:22-bookworm-slim`. Do not switch to Alpine for MVP because `better-sqlite3` native binaries commonly fail or require extra work under musl.

Docker Compose runs the application and mounts persistent SQLite storage:

```yaml
services:
  flow-bridge:
    volumes:
      - ${DATA_DIR:-./data}:/app/data
```

`DATA_DIR` is a host path. `DB_PATH` is the path visible inside the container. Recommended values are:

```env
# Repository example
DATA_DIR=./data
DB_PATH=/app/data/flow-bridge.db

# Example production host override
DATA_DIR=/srv/flow-bridge/data
DB_PATH=/app/data/flow-bridge.db
```

The deployment must preserve the mounted data directory across container replacement.

## Network And TLS

- Gitea must be able to reach the service's webhook URL.
- Use an internal network or other appropriate access boundary.
- TLS may terminate at an existing internal reverse proxy.
- The application exposes no management UI or separate administrative API.

## Recovery Procedure

For a failed delivery:

1. Inspect the redacted application error and Gitea delivery result.
2. Correct Flow membership, configuration, credentials, or service availability as applicable.
3. Trigger manual resend in Gitea.
4. Confirm that idempotency reused an existing anchor when one had already been persisted.

Do not manually insert delivery rows to hide failures.
