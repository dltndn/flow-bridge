# Gitea Webhook

## Endpoint And Gitea Setup

- Endpoint: `POST /webhooks/gitea`
- Recommended setup: one organization-level Gitea webhook rather than repeating repository hooks.
- Method: POST.
- Content type: `application/json`.
- Secret: the same value configured as `GITEA_WEBHOOK_SECRET`.
- Trigger selection may include all events because unsupported payloads return success without Flow writes.

## Raw-Body Signature Verification

Gitea sends the hex HMAC-SHA256 of the raw request body in `X-Gitea-Signature`, keyed by the webhook secret.

Implementation requirements:

- bootstrap Nest with `NestFactory.create(AppModule, { rawBody: true })`;
- calculate HMAC from `req.rawBody`, not reserialized JSON;
- reject a missing or malformed signature with 401;
- compare bytes with `crypto.timingSafeEqual`;
- compare buffer lengths before `timingSafeEqual`, because it throws for unequal lengths;
- do not log the secret, raw signature, or full raw body on failure.

## Payload-Based Event Mapping

Mapping uses payload fields, not `X-Gitea-Event` or `X-Gitea-Event-Type`. Evaluate these rules from top to bottom and take the first match:

| Payload condition | Kind | Result |
| --- | --- | --- |
| `action=opened` and `pull_request` exists | `thread` | PR anchor |
| `action=reopened` and `pull_request` exists | `comment` | Reopened |
| `action=closed`, `pull_request` exists, and `pull_request.merged=true` | `comment` | Merged |
| `action=closed` and `pull_request` exists | `comment` | Closed without merge |
| `action=review_requested` | `comment` | Reviewer requested |
| `action=review_request_removed` | none | Ignore |
| `action=reviewed` and `review.type=pull_request_review_approved` | `comment` | Approved |
| `action=reviewed` and `review.type=pull_request_review_rejected` | `comment` | Changes requested |
| `action=reviewed` and `review.type=pull_request_review_comment` | `comment` | Review comment |
| `action=created`, and both `comment` and `issue` exist | `comment` | General PR or issue comment |
| Any other payload | none | Ignore |

An ignored event returns `null` from the mapper. The controller returns 200 and does not invoke bridge dispatch.

Payloads that look like a supported event but lack a required field are invalid and return 400 rather than being silently treated as unsupported.

## Identifiers

### Thread key

```text
gitea:{repository.full_name}:{number}
```

Use `pull_request.number` for PR events and `issue.number` for general comment events. Do not include issue or PR type. Gitea shares the repository number sequence, and PR general comments arrive in issue-shaped payloads; adding type would split one PR across two Flow threads.

### Routing key

Use `repository.full_name`, for example `owner/repo`.

### Delivery ID

Use `X-Gitea-Delivery` when present. When absent, use the SHA-256 hash of the raw request body. The fallback must be deterministic for the same body.

## Payload Fields

Declare only fields used by mapping or templates:

- common: `action`, `repository.full_name`, `sender.login`, `sender.full_name`;
- PR: `pull_request.number`, `title`, `body`, `html_url`, `user`, `merged`, `head.ref`, `base.ref`;
- review: `review.type`, `review.content`;
- reviewer request: `requested_reviewer.login`, `requested_reviewer.full_name`;
- general comment: `issue.number`, `title`, `html_url`, `user`, `comment.body`, `comment.html_url`, `comment.user`, `is_pull`.

Use a person's non-empty `full_name`; otherwise use `login`.

## Anchor Templates

PR anchor title:

```text
[owner/repo] PR #42 · {pr.title}
```

PR anchor body:

```text
작성자: {user}
브랜치: {head.ref} → {base.ref}
링크: {pr.html_url}

{first 500 characters of pr.body}
```

Issue anchor title, created only on a lazy comment path:

```text
[owner/repo] #7 · {issue.title}
```

Issue anchor body:

```text
작성자: {user}
링크: {issue.html_url}
```

## Comment Templates

| Event | Content |
| --- | --- |
| Approved | `✅ {sender}님이 승인했습니다.` |
| Changes requested | `🔄 {sender}님이 변경을 요청했습니다.` followed by non-empty review content |
| Review comment | `💬 {sender}님의 리뷰 코멘트:` followed by non-empty review content |
| General comment | `💬 {sender}:` followed by the first 1,000 characters of `comment.body` and the comment URL |
| Merged | `🔀 {sender}님이 머지했습니다.` |
| Closed | `⛔ {sender}님이 닫았습니다.` |
| Reopened | `♻️ {sender}님이 다시 열었습니다.` |
| Reviewer requested | `👀 {sender}님이 {reviewer}님에게 리뷰를 요청했습니다.` |

Keep all Gitea wording in one template module.

## Template Constraints

- Truncate final titles to 200 characters.
- Truncate final post bodies and comments to 10,000 characters.
- Keep output readable as plain text; Flow Markdown or HTML rendering is not an MVP dependency.
- Never send empty `contents`; author and link lines keep anchor bodies non-empty.
- Omit optional empty PR or review content rather than emitting blank content sections.
- Include visible raw URLs so links remain useful without rich rendering.
