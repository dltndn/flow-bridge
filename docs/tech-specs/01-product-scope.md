# Product Scope

## Purpose

Gitea currently emits pull-request, review, and comment notifications by email, which makes internal inboxes noisy. `flow-bridge` sends the selected events to Flow so a team can follow each pull request or issue conversation in one Flow thread.

## Product Goals

1. Receive selected Gitea PR-related events through one organization-level webhook endpoint.
2. Represent one PR or issue number in one repository as one Flow anchor post.
3. Add later review, comment, merge, close, and reopen events as comments on the existing post.
4. Recover when an opening event was missed by creating the anchor lazily from a later comment event.
5. Allow a future source such as Jenkins to be added as a new adapter module without changing the bridge core or Flow boundary.

The one-thread rule is the main product invariant. Creating a new Flow post for every event would recreate the notification noise this service is intended to remove.

## Supported Events

| Event | MVP behavior |
| --- | --- |
| PR opened | Create the anchor Flow post |
| PR reopened | Add a comment |
| PR closed without merge | Add a comment |
| PR merged | Add a comment |
| Reviewer requested | Add a comment |
| Review approved | Add a comment |
| Review changes requested | Add a comment |
| Review comment submitted | Add a comment |
| General PR or issue comment created | Add a comment, creating the anchor first when missing |
| Reviewer request removed | Ignore and return success |
| PR synchronization from new commits | Ignore and return success |
| Issue opened or closed | Ignore and return success |
| Push, release, wiki, assignment, edited/deleted comments, and all other events | Ignore and return success |

Issue lifecycle events are intentionally ignored, but issue comments are supported. An issue can therefore have a Flow anchor created lazily without Flow receiving its opened or closed event.

## Technical Goals

- Keep source-specific authentication, payload parsing, and message formatting outside the bridge core.
- Keep Flow field names, authentication, retries, and response parsing inside one egress client.
- Make retries from the Gitea delivery UI safe under normal failure conditions.
- Keep operations simple enough for a small internal service.

## MVP Operating Assumptions

- One application instance processes low-volume internal webhook traffic.
- One local SQLite database is sufficient.
- Gitea can reach the deployed webhook endpoint over the internal network.
- Operators can inspect failed Gitea webhook deliveries and trigger manual resend.
- A Flow personal API key is available from an operator account that participates in every target Flow project.
- The Flow post author will appear as the personal API key owner; there is no separate bot account.
- A reverse proxy may provide TLS outside the application.

## Non-Goals

- Message queues, retry workers, horizontal scaling, distributed locks, or high-volume processing.
- A management UI or metrics dashboard.
- Flow-to-Gitea synchronization.
- Gitea-user to Flow-user mapping or mentions.
- Flow task, schedule, or todo creation.
- Updating an anchor post after a PR title edit.
- Disabling Gitea email notifications for individual users.
- Processing issue lifecycle events or PR synchronization events.
