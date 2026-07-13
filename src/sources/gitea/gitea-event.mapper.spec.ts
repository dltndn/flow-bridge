import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  GiteaEventRenderer,
  GiteaPayloadValidationError,
  mapGiteaEvent,
} from './gitea-event.mapper';
import { GiteaPayload } from './gitea.types';

const fixtureDirectory = join(process.cwd(), 'test/fixtures/gitea');

function fixture(name: string): GiteaPayload {
  return JSON.parse(
    readFileSync(join(fixtureDirectory, `${name}.json`), 'utf8'),
  ) as GiteaPayload;
}

function clone<T>(value: T): T {
  return structuredClone(value);
}

function renderer() {
  const renderThread: GiteaEventRenderer['renderThread'] = jest.fn(
    (event) => ({
      title: `thread:${event.type}`,
      body: `thread-body:${event.type}`,
    }),
  );
  const renderComment: GiteaEventRenderer['renderComment'] = jest.fn(
    (event) => ({
      thread: {
        title: `thread:${event.type}`,
        body: `thread-body:${event.type}`,
      },
      comment: { body: `comment:${event.type}` },
    }),
  );

  return { renderThread, renderComment };
}

function map(
  payload: unknown,
  deliveryId: string | null = 'delivery-from-header',
) {
  const rawBody = Buffer.from(JSON.stringify(payload));
  const templates = renderer();
  const result = mapGiteaEvent(
    payload,
    { deliveryId: deliveryId ?? undefined, rawBody },
    templates,
  );

  return { rawBody, result, templates };
}

describe('mapGiteaEvent', () => {
  it.each([
    ['pull_request_opened', 'opened', 'thread'],
    ['pull_request_reopened', 'reopened', 'comment'],
    ['pull_request_closed', 'closed', 'comment'],
    ['pull_request_review_requested', 'reviewer-requested', 'comment'],
    ['pull_request_review_approved', 'review-approved', 'comment'],
    ['pull_request_review_rejected', 'review-rejected', 'comment'],
    ['pull_request_review_comment', 'review-comment', 'comment'],
    ['pull_request_comment_created', 'general-comment', 'comment'],
  ] as const)(
    'maps measured fixture %s as %s',
    (fixtureName, expectedType, expectedKind) => {
      const { result } = map(fixture(fixtureName));

      expect(result).toMatchObject({
        source: 'gitea',
        deliveryId: 'delivery-from-header',
        routingKey: 'owner-example/sample-bundling',
        threadKey: 'gitea:owner-example/sample-bundling:1',
        kind: expectedKind,
      });
      expect(
        result?.kind === 'thread'
          ? result.thread.title
          : result?.comment.body,
      ).toBe(
        expectedKind === 'thread'
          ? `thread:${expectedType}`
          : `comment:${expectedType}`,
      );
    },
  );

  it('recognizes merged before unmerged closed using a synthetic variant', () => {
    const payload = clone(fixture('pull_request_closed'));
    payload.pull_request!.merged = true;

    const { result } = map(payload);

    expect(result).toMatchObject({
      kind: 'comment',
      comment: { body: 'comment:merged' },
    });
  });

  it('uses the same number-only thread key for synthetic issue and measured PR comments', () => {
    const pullRequestComment = fixture('pull_request_comment_created');
    const issueComment = clone(pullRequestComment);
    delete issueComment.pull_request;
    issueComment.is_pull = false;

    const prResult = map(pullRequestComment).result;
    const issueResult = map(issueComment).result;

    expect(prResult?.threadKey).toBe(
      'gitea:owner-example/sample-bundling:1',
    );
    expect(issueResult?.threadKey).toBe(prResult?.threadKey);
  });

  it('uses a deterministic raw-body SHA-256 when delivery header is absent', () => {
    const payload = fixture('pull_request_opened');
    const first = map(payload, null);
    const second = map(payload, null);
    const expected = createHash('sha256').update(first.rawBody).digest('hex');

    expect(first.result?.deliveryId).toBe(expected);
    expect(second.result?.deliveryId).toBe(expected);
  });

  it('does not require event-name headers for classification', () => {
    const { result } = map(fixture('pull_request_review_approved'));

    expect(result?.kind).toBe('comment');
  });

  it.each([
    ['review request removed', { action: 'review_request_removed' }],
    ['unrelated action', { action: 'synchronized' }],
    [
      'unknown review type',
      {
        ...fixture('pull_request_review_approved'),
        review: { type: 'future_review_type', content: '' },
      },
    ],
    ['unrelated created payload', { action: 'created', release: {} }],
  ])('returns null for unsupported %s', (_caseName, payload) => {
    expect(map(payload).result).toBeNull();
  });

  it.each([
    [
      'PR title',
      () => {
        const payload = clone(fixture('pull_request_opened'));
        delete payload.pull_request!.title;
        return payload;
      },
    ],
    [
      'repository full name',
      () => {
        const payload = clone(fixture('pull_request_reopened'));
        delete payload.repository!.full_name;
        return payload;
      },
    ],
    [
      'requested reviewer',
      () => {
        const payload = clone(fixture('pull_request_review_requested'));
        delete payload.requested_reviewer;
        return payload;
      },
    ],
    [
      'review content type',
      () => {
        const payload = clone(fixture('pull_request_review_approved'));
        payload.review!.content = 42 as unknown as string;
        return payload;
      },
    ],
    [
      'comment body',
      () => {
        const payload = clone(fixture('pull_request_comment_created'));
        delete payload.comment!.body;
        return payload;
      },
    ],
  ])('throws a safe validation error for missing/invalid %s', (_name, make) => {
    expect(() => map(make())).toThrow(GiteaPayloadValidationError);
    expect(() => map(make())).toThrow('Invalid Gitea webhook payload');
  });

  it('treats a partial comment shape as malformed, not unsupported', () => {
    const payload = clone(fixture('pull_request_comment_created'));
    delete payload.issue;

    expect(() => map(payload)).toThrow(GiteaPayloadValidationError);
  });

  it('treats a non-object PR container as malformed on a PR action', () => {
    const payload = {
      action: 'opened',
      pull_request: 'not-an-object',
    };

    expect(() => map(payload)).toThrow(GiteaPayloadValidationError);
  });

  it.each([
    [
      'issue',
      {
        action: 'created',
        issue: 'not-an-object',
      },
    ],
    [
      'comment',
      {
        action: 'created',
        comment: 'not-an-object',
      },
    ],
  ])(
    'treats a non-object %s container as malformed on created',
    (_name, payload) => {
      expect(() => map(payload)).toThrow(GiteaPayloadValidationError);
    },
  );

  it('keeps an opened issue without a PR container unsupported', () => {
    const payload = {
      action: 'opened',
      issue: fixture('pull_request_comment_created').issue,
    };

    expect(map(payload).result).toBeNull();
  });

  it('returns a bounded 400-compatible error without payload data', () => {
    const payload = clone(fixture('pull_request_opened'));
    const privateTitle = payload.pull_request!.title!;
    delete payload.pull_request!.title;

    try {
      map(payload);
      throw new Error('Expected mapping to fail');
    } catch (error) {
      expect(error).toBeInstanceOf(GiteaPayloadValidationError);
      const validationError = error as GiteaPayloadValidationError;
      expect(validationError.getStatus()).toBe(400);
      expect(JSON.stringify(validationError.getResponse())).not.toContain(
        privateTitle,
      );
    }
  });
});
