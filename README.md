# flow-bridge

`flow-bridge` receives selected organization-level Gitea webhooks and sends
them to Flow. One pull request or issue conversation maps to one Flow anchor
post; later supported events become comments on that post.

The MVP is a single Node.js process with one local SQLite database. It does not
support multiple application replicas, distributed locking, a retry worker, or
a management UI. See the [technical specifications](docs/tech-specs/00-overview.md)
for the complete behavior.

## Prerequisites

- Node.js 22 LTS and npm for local development
- Docker Engine with Docker Compose v2 for container deployment
- An organization-level Gitea webhook that can reach this service
- A Flow personal API key and target Flow project IDs

## Configuration

Create an untracked runtime configuration file:

```sh
cp .env.example .env
```

Replace every `replace-with-...` value in `.env`. Do not commit `.env` or put
credentials in command history, logs, fixtures, or tracked files.

| Variable | Required | Purpose |
| --- | --- | --- |
| `PORT` | No; default `3000` | Application and published Compose port |
| `GITEA_WEBHOOK_SECRET` | Yes | Secret shared with the Gitea webhook |
| `FLOW_API_KEY` | Yes | Personal Flow API key |
| `FLOW_BASE_URL` | No | Flow API base URL; defaults to `https://api.flow.team` |
| `FLOW_DEFAULT_PROJECT_ID` | Yes | Fallback Flow project ID |
| `FLOW_PROJECT_MAP` | No | JSON object mapping repository routing keys to Flow project IDs |
| `DATA_DIR` | No; default `./data` | Host directory mounted by Compose |
| `DB_PATH` | No | SQLite path for a local application run |

For example, `FLOW_PROJECT_MAP={"team/backend":"1234"}` routes that repository
to project `1234`; all other repositories use `FLOW_DEFAULT_PROJECT_ID`.

The two database paths are intentionally different:

- Local Node.js run: `DB_PATH=./data/flow-bridge.db`.
- Docker Compose: the host `${DATA_DIR:-./data}` directory is mounted at
  `/app/data`, and Compose forces `DB_PATH=/app/data/flow-bridge.db` inside the
  container. A `DB_PATH` value in `.env` cannot move container data outside the
  persistent mount.

## Local development

Install dependencies and start the development server:

```sh
npm install
npm run start:dev
```

The application loads `.env` automatically. Check liveness at
`http://localhost:3000/health` (or the configured `PORT`):

```sh
curl --fail http://localhost:3000/health
```

The expected response is `{"status":"ok"}`. This is a shallow process health
check; it deliberately does not call Flow.

Build and run the compiled application with:

```sh
npm run build
npm start
```

## Docker

The image uses Node.js 22 on Debian bookworm-slim, not Alpine, so the
`better-sqlite3` native module is built and run against a compatible libc.

For the default data path, create the bind-mount directory and start Compose:

```sh
mkdir -p data
docker compose up --build -d
docker compose ps
curl --fail http://localhost:3000/health
```

If `DATA_DIR` or `PORT` differs in `.env`, use that host directory and published
port in the commands above. `docker compose ps` should report the service as
healthy. View redacted operational logs with `docker compose logs flow-bridge`.

To build and run the image without Compose:

```sh
docker build -t flow-bridge:local .
mkdir -p data
docker run --rm --name flow-bridge \
  --env-file .env \
  -e PORT=3000 \
  -e DB_PATH=/app/data/flow-bridge.db \
  -p 3000:3000 \
  -v "$(pwd)/data:/app/data" \
  flow-bridge:local
```

Stop Compose without removing the host database:

```sh
docker compose down
```

The SQLite file is `${DATA_DIR:-./data}/flow-bridge.db` on the host. Preserve
that directory during upgrades and container replacement. Deploy exactly one
application instance against one mounted database; the in-process dispatcher
and SQLite state do not provide safe coordination across replicas.

## Gitea organization webhook

In the Gitea organization settings, add a Gitea webhook with:

- Target URL: `https://<flow-bridge-host>/webhooks/gitea`
- Content type: `application/json`
- Secret: the same value used for `GITEA_WEBHOOK_SECRET`
- Event selection: the pull-request/review and issue-comment categories needed
  by the organization

Configure the webhook at organization level so repositories share one endpoint
and shared secret. Keep the endpoint behind the appropriate internal network or
reverse proxy; TLS may terminate at that proxy. The service validates
`X-Gitea-Signature` over the raw request body and uses `X-Gitea-Delivery` for
delivery idempotency. Unsupported event actions are intentionally acknowledged
with HTTP 200 and do not create Flow content.

## Flow access and attribution

`FLOW_API_KEY` is a personal API key. Its owner must be a member of the default
Flow project and every project ID in `FLOW_PROJECT_MAP` before rollout. A missing
membership commonly produces HTTP 403. All posts and comments created by this
service are visibly attributed to that personal account; the MVP does not use a
separate bot account or map Gitea users to Flow users.

## Tests

Tests use mocked Flow calls and isolated SQLite databases; they do not require
real Gitea or Flow credentials:

```sh
npm test
npm run build
```

Validate deployment configuration after populating `.env`:

```sh
docker compose config
```

## Failure recovery and operating limits

For retryable Flow responses, the service waits one second and retries once. If
delivery still fails, or an unexpected store error occurs, the Gitea webhook
returns HTTP 500. Gitea retains the failed delivery for an operator-driven
recovery:

1. Inspect the redacted application error and the failed Gitea delivery.
2. Correct project membership, configuration, credentials, or availability.
3. Manually resend the delivery from Gitea.
4. Confirm the existing anchor was reused when its mapping had already been
   saved.

Do not insert delivery rows manually to suppress a failure. There is no
automatic background retry or reconciliation process.

Two crash windows are accepted for this MVP. If Flow accepts an anchor but the
process crashes before saving its thread mapping, a resend can create a duplicate
anchor. If Flow accepts a comment but the process crashes before saving delivery
completion, a resend can create a duplicate comment. Normal retries are
idempotent after the corresponding SQLite state is saved, but neither Flow side
effect can be part of the local SQLite transaction.

One slow Flow call also blocks later supported deliveries because dispatch is
globally serialized inside the single process. The `/health` endpoint only
checks that the application is running; a Flow outage appears as failed webhook
deliveries rather than an unhealthy container.
