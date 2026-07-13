import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';

import { AppConfiguration } from '../../config/configuration';

interface GiteaRawRequest {
  headers: Record<string, string | string[] | undefined>;
  rawBody?: Buffer;
}

@Injectable()
export class GiteaSignatureGuard implements CanActivate {
  constructor(
    private readonly configuration: ConfigService<AppConfiguration, true>,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<GiteaRawRequest>();
    const signature = request.headers['x-gitea-signature'];

    if (
      typeof signature !== 'string' ||
      !/^(?:[0-9a-fA-F]{2})+$/.test(signature) ||
      !Buffer.isBuffer(request.rawBody)
    ) {
      throw new UnauthorizedException();
    }

    const supplied = Buffer.from(signature, 'hex');
    const expected = createHmac(
      'sha256',
      this.configuration.get('giteaWebhookSecret', { infer: true }),
    )
      .update(request.rawBody)
      .digest();

    if (supplied.length !== expected.length) {
      throw new UnauthorizedException();
    }

    if (!timingSafeEqual(supplied, expected)) {
      throw new UnauthorizedException();
    }

    return true;
  }
}
