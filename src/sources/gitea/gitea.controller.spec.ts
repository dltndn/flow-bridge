import { INestApplication, Logger } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { createHmac } from 'node:crypto';
import request from 'supertest';

import { BridgeService } from '../../bridge/bridge.service';
import { validateConfiguration } from '../../config/configuration';
import { GiteaModule } from './gitea.module';

describe('GiteaController', () => {
  const secret = process.env.GITEA_WEBHOOK_SECRET!;
  const dispatch = jest.fn<Promise<void>, [unknown]>(async () => undefined);
  let debug: jest.SpyInstance;
  let warn: jest.SpyInstance;
  let error: jest.SpyInstance;
  let app: INestApplication;

  beforeAll(async () => {
    debug = jest
      .spyOn(Logger.prototype, 'debug')
      .mockImplementation(() => undefined);
    warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    error = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          validate: validateConfiguration,
        }),
        GiteaModule,
      ],
    })
      .overrideProvider(BridgeService)
      .useValue({ dispatch })
      .compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    app.useLogger(false);
    await app.listen(0, '127.0.0.1');
  });

  afterAll(async () => {
    await app.close();
    debug.mockRestore();
    warn.mockRestore();
    error.mockRestore();
  });

  beforeEach(() => {
    dispatch.mockReset();
    dispatch.mockResolvedValue(undefined);
    debug.mockClear();
    warn.mockClear();
    error.mockClear();
  });

  function post(body: unknown, signatureOverride?: string) {
    const rawBody = JSON.stringify(body);
    const signature =
      signatureOverride ??
      createHmac('sha256', secret).update(rawBody).digest('hex');

    return request(app.getHttpServer())
      .post('/webhooks/gitea')
      .set('Content-Type', 'application/json')
      .set('X-Gitea-Signature', signature)
      .set('X-Gitea-Delivery', 'controller-delivery')
      .send(rawBody);
  }

  it('returns 200 without dispatch for an ignored payload', async () => {
    const privatePayload = 'PRIVATE_IGNORED_RAW_PAYLOAD';

    await post({ action: 'synchronized', privatePayload }).expect(200);

    expect(dispatch).not.toHaveBeenCalled();
    expect(debug).toHaveBeenCalledTimes(1);
    expect(debug).toHaveBeenCalledWith(
      'Ignored unsupported Gitea webhook event',
    );
    const logged = JSON.stringify(debug.mock.calls);
    expect(logged).not.toContain(privatePayload);
    expect(logged).not.toContain(secret);
  });

  it('returns 400 for a malformed supported payload', async () => {
    const privatePayload = 'PRIVATE_MALFORMED_RAW_PAYLOAD';

    await post({
      action: 'opened',
      pull_request: {},
      privatePayload,
    }).expect(400);

    expect(dispatch).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      'Rejected malformed supported Gitea webhook payload',
    );
    const logged = JSON.stringify(warn.mock.calls);
    expect(logged).not.toContain(privatePayload);
    expect(logged).not.toContain(secret);
  });

  it('dispatches a valid mapped event exactly once and returns 200', async () => {
    await post({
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
    }).expect(200);

    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        source: 'gitea',
        deliveryId: 'controller-delivery',
        threadKey: 'gitea:owner/repo:42',
        kind: 'thread',
      }),
    );
  });

  it('returns 500 when bridge dispatch fails', async () => {
    const privateFailure = 'PRIVATE_FLOW_KEY_OR_ERROR_DETAIL';
    const privateTitle = 'PRIVATE_PULL_REQUEST_TITLE';
    dispatch.mockRejectedValueOnce(new Error(privateFailure));

    await post({
      action: 'opened',
      repository: { full_name: 'owner/repo' },
      sender: { login: 'sender', full_name: '' },
      pull_request: {
        number: 42,
        title: privateTitle,
        body: '',
        html_url: 'https://git.example.test/owner/repo/pulls/42',
        user: { login: 'author', full_name: 'Author Name' },
        merged: false,
        head: { ref: 'feature/bridge' },
        base: { ref: 'main' },
      },
    }).expect(500);

    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(
      'Gitea webhook dispatch failed',
      {
        source: 'gitea',
        deliveryId: 'controller-delivery',
        threadKey: 'gitea:owner/repo:42',
        routingKey: 'owner/repo',
      },
    );
    const logged = JSON.stringify(error.mock.calls);
    expect(logged).not.toContain(privateFailure);
    expect(logged).not.toContain(privateTitle);
    expect(logged).not.toContain(secret);
  });

  it('is protected by the signature guard', async () => {
    await post({ action: 'synchronized' }, '0'.repeat(64)).expect(401);

    expect(dispatch).not.toHaveBeenCalled();
  });
});
