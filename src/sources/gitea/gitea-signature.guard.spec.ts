import {
  ExecutionContext,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'node:crypto';

import { GiteaSignatureGuard } from './gitea-signature.guard';

describe('GiteaSignatureGuard', () => {
  const secret = 'local-test-secret';
  const rawBody = Buffer.from('{ "action": "opened" }');
  let warn: jest.SpyInstance;

  beforeEach(() => {
    warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    warn.mockRestore();
  });

  function context(
    signature: string | string[] | undefined,
    includeRawBody = true,
  ): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => ({
          headers: { 'x-gitea-signature': signature },
          ...(includeRawBody ? { rawBody } : {}),
        }),
      }),
    } as ExecutionContext;
  }

  function guard(): GiteaSignatureGuard {
    return new GiteaSignatureGuard(
      new ConfigService({ giteaWebhookSecret: secret }),
    );
  }

  it('accepts a valid HMAC for the exact raw bytes', () => {
    const signature = createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');

    expect(guard().canActivate(context(signature))).toBe(true);
  });

  it.each([
    ['missing', undefined],
    ['non-hex', 'z'.repeat(64)],
    ['odd-length', 'a'.repeat(63)],
    ['wrong byte length', 'ab'],
    ['multiple values', ['a'.repeat(64)]],
  ])('rejects a %s signature with a safe 401', (_caseName, signature) => {
    expect(() => guard().canActivate(context(signature))).toThrow(
      UnauthorizedException,
    );
  });

  it('rejects an incorrect same-length signature with a safe 401', () => {
    expect(() => guard().canActivate(context('0'.repeat(64)))).toThrow(
      UnauthorizedException,
    );
  });

  it('warns safely without exposing signature inputs or raw request data', () => {
    const privateSignature = 'f'.repeat(64);

    expect(() => guard().canActivate(context(privateSignature))).toThrow(
      UnauthorizedException,
    );

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      'Rejected Gitea webhook request with invalid signature',
    );
    const logged = JSON.stringify(warn.mock.calls);
    expect(logged).not.toContain(secret);
    expect(logged).not.toContain(privateSignature);
    expect(logged).not.toContain(rawBody.toString('utf8'));
  });

  it('rejects a request without captured raw bytes with a safe 401', () => {
    const signature = createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex');

    expect(() => guard().canActivate(context(signature, false))).toThrow(
      UnauthorizedException,
    );
  });
});
