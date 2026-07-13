import {
  Controller,
  HttpCode,
  HttpStatus,
  InternalServerErrorException,
  Logger,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { BridgeEvent } from '../../bridge/bridge-event';
import { BridgeService } from '../../bridge/bridge.service';
import {
  GiteaPayloadValidationError,
  mapGiteaEvent,
} from './gitea-event.mapper';
import { GiteaSignatureGuard } from './gitea-signature.guard';
import { GiteaTemplates } from './gitea-templates';

interface GiteaWebhookRequest {
  body: unknown;
  rawBody: Buffer;
  headers: Record<string, string | string[] | undefined>;
}

@Controller('webhooks/gitea')
export class GiteaController {
  private readonly logger = new Logger(GiteaController.name);

  constructor(
    private readonly bridge: BridgeService,
    private readonly templates: GiteaTemplates,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @UseGuards(GiteaSignatureGuard)
  async receive(@Req() request: GiteaWebhookRequest): Promise<void> {
    const deliveryHeader = request.headers['x-gitea-delivery'];
    let event: BridgeEvent | null;

    try {
      event = mapGiteaEvent(
        request.body,
        {
          rawBody: request.rawBody,
          deliveryId:
            typeof deliveryHeader === 'string'
              ? deliveryHeader
              : undefined,
        },
        this.templates,
      );
    } catch (error) {
      if (error instanceof GiteaPayloadValidationError) {
        this.logger.warn('Rejected malformed supported Gitea webhook payload');
      }

      throw error;
    }

    if (event === null) {
      this.logger.debug('Ignored unsupported Gitea webhook event');
      return;
    }

    try {
      await this.bridge.dispatch(event);
    } catch {
      this.logger.error('Gitea webhook dispatch failed', {
        source: boundedIdentifier(event.source),
        deliveryId: boundedIdentifier(event.deliveryId),
        threadKey: boundedIdentifier(event.threadKey),
        routingKey: boundedIdentifier(event.routingKey),
      });
      throw new InternalServerErrorException();
    }
  }
}

function boundedIdentifier(value: string): string {
  return Array.from(value).slice(0, 200).join('');
}
