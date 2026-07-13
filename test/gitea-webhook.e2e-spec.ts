import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createHmac } from 'node:crypto';
import request from 'supertest';

import { AppModule } from '../src/app.module';

describe('Gitea webhook module graph', () => {
  const secret = process.env.GITEA_WEBHOOK_SECRET!;
  let app: INestApplication;
  let fetchMock: jest.SpiedFunction<typeof fetch>;

  beforeAll(async () => {
    fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          response: {
            success: true,
            code: 200,
            message: 'ok',
            data: { postId: 'flow-post-1' },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    app.useLogger(false);
    await app.listen(0, '127.0.0.1');
  });

  afterAll(async () => {
    await app.close();
    fetchMock.mockRestore();
  });

  function post(body: unknown, deliveryId: string, valid = true) {
    const rawBody = JSON.stringify(body);
    const signature = createHmac('sha256', secret)
      .update(valid ? rawBody : `${rawBody}tampered`)
      .digest('hex');

    return request(app.getHttpServer())
      .post('/webhooks/gitea')
      .set('Content-Type', 'application/json')
      .set('X-Gitea-Signature', signature)
      .set('X-Gitea-Delivery', deliveryId)
      .send(rawBody);
  }

  it('routes one locally signed request through BridgeService to mocked Flow', async () => {
    await post(
      {
        action: 'opened',
        repository: { full_name: 'owner/repo' },
        sender: { login: 'sender', full_name: '' },
        pull_request: {
          number: 42,
          title: 'Ship the bridge',
          body: '',
          html_url: 'https://git.example.test/owner/repo/pulls/42',
          user: { login: 'author', full_name: 'Author Name' },
          merged: false,
          head: { ref: 'feature/bridge' },
          base: { ref: 'main' },
        },
      },
      'e2e-valid',
    ).expect(200);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.flow.team/user/posts/projects/test-project-id',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          title: '[owner/repo] PR #42 · Ship the bridge',
          contents: [
            '작성자: Author Name',
            '브랜치: feature/bridge → main',
            '링크: https://git.example.test/owner/repo/pulls/42',
          ].join('\n'),
        }),
      }),
    );
  });

  it('causes no Flow write for an invalid signature or unsupported event', async () => {
    fetchMock.mockClear();

    await post({ action: 'synchronized' }, 'e2e-invalid', false).expect(
      401,
    );
    await post({ action: 'synchronized' }, 'e2e-unsupported').expect(200);

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
