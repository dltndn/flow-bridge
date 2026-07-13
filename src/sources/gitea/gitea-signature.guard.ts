import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Logger,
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
  private readonly logger = new Logger(GiteaSignatureGuard.name);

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
      return this.reject();
    }

    const supplied = Buffer.from(signature, 'hex');
    const expected = createHmac(
      'sha256',
      this.configuration.get('giteaWebhookSecret', { infer: true }),
    )
      .update(request.rawBody)
      .digest();

    if (supplied.length !== expected.length) {
      return this.reject();
    }

    if (!timingSafeEqual(supplied, expected)) {
      return this.reject();
    }

    return true;
  }

  private reject(): never {
    this.logger.warn('Rejected Gitea webhook request with invalid signature');
    throw new UnauthorizedException();
  }
}
