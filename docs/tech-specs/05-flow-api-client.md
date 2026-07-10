# Flow API Client

## Boundary

The bridge core depends only on this interface:

```ts
export interface FlowPostRef {
  postId: string;
}

export class FlowClient {
  createPost(projectId: string, title: string, body: string): Promise<FlowPostRef>;
  createComment(postId: string, body: string): Promise<void>;
}
```

Flow URLs, request fields, authentication, response parsing, retry policy, and error details remain inside the Flow module.

## Common Request Rules

Base URL:

```text
FLOW_BASE_URL, default https://api.flow.team
```

Headers:

```http
Content-Type: application/json
x-flow-api-key: {FLOW_API_KEY}
```

Use Node's built-in `fetch`. Apply a 10-second timeout to each attempt with `AbortSignal.timeout` or equivalent behavior.

Never log or return the Flow API key.

## Create Post

Request:

```http
POST /user/posts/projects/{projectId}
```

```json
{
  "title": "string",
  "contents": "string"
}
```

Constraints:

- `projectId`: numeric string, 1 to 15 characters.
- `title`: required, 1 to 200 characters.
- `contents`: required, 1 to 10,000 characters.
- Do not send `files`, `imageFiles`, or `viewPermission` in MVP.

Successful response data includes:

```json
{
  "projectId": "string",
  "postId": "string",
  "tinyUrl": "string"
}
```

Return `response.data.postId` as `FlowPostRef.postId`. The bridge does not depend on the other response fields.

## Create Comment

Request:

```http
POST /user/comments/{postId}
```

```json
{
  "contents": "string"
}
```

Constraints:

- `postId`: numeric string, 1 to 15 characters.
- `contents`: required, 1 to 10,000 characters.

Successful response data includes `projectId`, `postId`, and `commentId`. Validate the common success envelope, but the MVP method returns no value.

## Response Envelope

Flow wraps successful and failed responses in a top-level `response` object.

Success shape:

```json
{
  "response": {
    "success": true,
    "code": 200,
    "message": "success",
    "data": {}
  }
}
```

Failure shape:

```json
{
  "response": {
    "success": false,
    "code": 403,
    "message": "error",
    "error": {
      "code": "FORBIDDEN_ERROR",
      "message": "string"
    }
  }
}
```

Treat a call as successful only when both conditions hold:

1. HTTP status is 2xx.
2. `response.success === true`.

Missing or malformed required envelope data is a Flow client failure.

## Retry Policy

- For HTTP 429 or 5xx, wait one second and retry once.
- If the retry fails, throw.
- Do not retry HTTP 4xx other than 429.
- Do not add background retries or hide a failed final attempt from the webhook request.

Each attempt receives its own timeout budget.

## Error Contract

Thrown Flow client errors should preserve safe diagnostic data when present:

- HTTP status;
- `response.error.code`;
- `response.error.message`;
- whether the request was a post or comment operation;
- final-attempt status.

For 403, add an operator hint to confirm that the Flow API key owner participates in the target project.

Do not include the API key, authorization headers, full environment configuration, or unbounded response bodies in errors or logs.

## Error Codes Relevant To Operations

Flow may report validation, authentication, authorization, not-found, conflict, precondition, limit, rate-limit, or internal errors. The bridge does not translate them into successful webhook responses. Final Flow failures propagate as internal webhook failures so Gitea records the delivery for manual resend.
