import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { ThreadStore } from '../src/bridge/thread-store';

type SignatureMode = 'valid' | 'missing' | 'malformed' | 'incorrect';

interface RecordedFlowCall {
  url: string;
  method: string | undefined;
  body: unknown;
}

const fixtureDirectory = join(__dirname, 'fixtures', 'gitea');

function loadFixture(name: string): unknown {
  return JSON.parse(
    readFileSync(join(fixtureDirectory, name), 'utf8'),
  ) as unknown;
}

function successfulFlowResponse(data: Record<string, unknown>): Response {
  return new Response(
    JSON.stringify({
      response: {
        success: true,
        code: 200,
        message: 'success',
        data,
      },
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}

function failedFlowResponse(status: number): Response {
  return new Response(
    JSON.stringify({
      response: {
        success: false,
        code: status,
        message: 'error',
        error: {
          code: 'TEST_FLOW_FAILURE',
          message: 'Synthetic Flow failure',
        },
      },
    }),
    { status, headers: { 'Content-Type': 'application/json' } },
  );
}

describe('Gitea webhook module graph', () => {
  const secret = process.env.GITEA_WEBHOOK_SECRET!;
  let app: INestApplication;
  let fetchMock: jest.SpiedFunction<typeof fetch>;

  beforeEach(async () => {
    fetchMock = jest
      .spyOn(global, 'fetch')
      .mockRejectedValue(new Error('Unexpected Flow request'));

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    app.useLogger(false);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    fetchMock.mockRestore();
  });

  function post(
    body: unknown,
    deliveryId: string,
    signatureMode: SignatureMode = 'valid',
  ) {
    const rawBody = JSON.stringify(body);
    const webhookRequest = request(app.getHttpServer())
      .post('/webhooks/gitea')
      .set('Content-Type', 'application/json')
      .set('X-Gitea-Delivery', deliveryId);

    if (signatureMode !== 'missing') {
      let signedBody = rawBody;

      if (signatureMode === 'incorrect') {
        signedBody = `${rawBody}tampered`;
      }

      const signature =
        signatureMode === 'malformed'
          ? 'not-hex'
          : createHmac('sha256', secret).update(signedBody).digest('hex');
      webhookRequest.set('X-Gitea-Signature', signature);
    }

    return webhookRequest.send(rawBody);
  }

  function recordedFlowCalls(): RecordedFlowCall[] {
    return fetchMock.mock.calls.map(([url, init]) => ({
      url: String(url),
      method: init?.method,
      body: JSON.parse(String(init?.body)) as unknown,
    }));
  }

  it('accepts a valid signed supported event through the complete module graph', async () => {
    fetchMock.mockResolvedValueOnce(
      successfulFlowResponse({
        projectId: '123456',
        postId: '123456789',
        tinyUrl: 'https://flow.example.test/post/123456789',
      }),
    );

    await post(
      loadFixture('pull_request_opened.json'),
      'e2e-valid',
    ).expect(200);

    expect(recordedFlowCalls()).toEqual([
      {
        url: 'https://api.flow.team/user/posts/projects/123456',
        method: 'POST',
        body: {
          title:
            '[owner-example/sample-bundling] PR #1 · Wel integration',
          contents: [
            '작성자: 홍길동',
            '브랜치: wel-integration → main',
            '링크: http://git.example.test/owner-example/sample-bundling/pulls/1',
          ].join('\n'),
        },
      },
    ]);
  });

  it.each([
    ['missing', 'missing'],
    ['malformed', 'malformed'],
    ['incorrect', 'incorrect'],
  ] as const)(
    'rejects a request when the signature is %s without calling Flow',
    async (_label, signatureMode) => {
      await post(
        loadFixture('pull_request_opened.json'),
        `e2e-${signatureMode}-signature`,
        signatureMode,
      ).expect(401);

      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it('acknowledges an unsupported event without calling Flow', async () => {
    await post(
      { action: 'synchronized' },
      'e2e-unsupported',
    ).expect(200);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects a malformed supported payload without calling Flow', async () => {
    await post(
      {
        action: 'opened',
        repository: { full_name: 'owner/repo' },
        sender: { login: 'sender', full_name: '' },
        pull_request: { number: 42 },
      },
      'e2e-malformed-payload',
    ).expect(400);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('creates a lazy anchor before a comment and links the comment to its post ID', async () => {
    fetchMock
      .mockResolvedValueOnce(
        successfulFlowResponse({
          projectId: '123456',
          postId: '987654321',
          tinyUrl: 'https://flow.example.test/post/987654321',
        }),
      )
      .mockResolvedValueOnce(
        successfulFlowResponse({
          projectId: '123456',
          postId: '987654321',
          commentId: '24680',
        }),
      );

    await post(
      loadFixture('pull_request_comment_created.json'),
      'e2e-lazy-comment',
    ).expect(200);

    expect(recordedFlowCalls()).toEqual([
      {
        url: 'https://api.flow.team/user/posts/projects/123456',
        method: 'POST',
        body: {
          title: '[owner-example/sample-bundling] #1 · Wel integration',
          contents: [
            '작성자: 홍길동',
            '링크: http://git.example.test/owner-example/sample-bundling/pulls/1',
          ].join('\n'),
        },
      },
      {
        url: 'https://api.flow.team/user/comments/987654321',
        method: 'POST',
        body: {
          contents: [
            '💬 홍길동:',
            '',
            '[flow-bridge fixture] PR 일반 댓글 이벤트 채집용',
            '',
            'http://git.example.test/owner-example/sample-bundling/pulls/1#issuecomment-84',
          ].join('\n'),
        },
      },
    ]);
  });

  it('does not repeat a Flow side effect for a completed delivery resend', async () => {
    fetchMock.mockResolvedValueOnce(
      successfulFlowResponse({
        projectId: '123456',
        postId: '123456789',
        tinyUrl: 'https://flow.example.test/post/123456789',
      }),
    );
    const payload = loadFixture('pull_request_opened.json');

    await post(payload, 'e2e-duplicate').expect(200);
    await post(payload, 'e2e-duplicate').expect(200);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(app.get(ThreadStore).hasDelivery('gitea', 'e2e-duplicate')).toBe(
      true,
    );
  });

  it('returns 500 after the final Flow retry and succeeds on resend', async () => {
    fetchMock
      .mockResolvedValueOnce(
        successfulFlowResponse({
          projectId: '123456',
          postId: '987654321',
          tinyUrl: 'https://flow.example.test/post/987654321',
        }),
      )
      .mockResolvedValueOnce(failedFlowResponse(500))
      .mockResolvedValueOnce(failedFlowResponse(500))
      .mockResolvedValueOnce(
        successfulFlowResponse({
          projectId: '123456',
          postId: '987654321',
          commentId: '24680',
        }),
      );
    const payload = loadFixture('pull_request_comment_created.json');
    const store = app.get(ThreadStore);

    await post(payload, 'e2e-flow-resend').expect(500);

    expect(store.hasDelivery('gitea', 'e2e-flow-resend')).toBe(false);
    expect(store.findThread('gitea:owner-example/sample-bundling:1')).toEqual(
      {
        threadKey: 'gitea:owner-example/sample-bundling:1',
        postId: '987654321',
        projectId: '123456',
      },
    );

    await post(payload, 'e2e-flow-resend').expect(200);

    expect(store.hasDelivery('gitea', 'e2e-flow-resend')).toBe(true);
    expect(recordedFlowCalls().map(({ url }) => url)).toEqual([
      'https://api.flow.team/user/posts/projects/123456',
      'https://api.flow.team/user/comments/987654321',
      'https://api.flow.team/user/comments/987654321',
      'https://api.flow.team/user/comments/987654321',
    ]);
  });
});
