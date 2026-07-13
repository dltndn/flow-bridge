import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { FlowClient } from '../flow/flow.client';
import { BridgeEvent } from './bridge-event';
import { ThreadStore } from './thread-store';

@Injectable()
export class BridgeService {
  private readonly defaultProjectId: string;
  private readonly projectMap: Record<string, string>;
  private dispatchChain: Promise<void> = Promise.resolve();

  constructor(
    private readonly store: ThreadStore,
    private readonly flowClient: FlowClient,
    config: ConfigService,
  ) {
    this.defaultProjectId = config.getOrThrow<string>(
      'flowDefaultProjectId',
    );
    this.projectMap = config.getOrThrow<Record<string, string>>(
      'flowProjectMap',
    );
  }

  dispatch(event: BridgeEvent): Promise<void> {
    const operation = this.dispatchChain.then(() =>
      this.performDispatch(event),
    );
    this.dispatchChain = operation.then(
      () => undefined,
      () => undefined,
    );

    return operation;
  }

  private async performDispatch(event: BridgeEvent): Promise<void> {
    if (this.store.hasDelivery(event.source, event.deliveryId)) {
      return;
    }

    let mapping = this.store.findThread(event.threadKey);

    if (mapping === null) {
      const projectId =
        this.projectMap[event.routingKey] ?? this.defaultProjectId;
      const post = await this.flowClient.createPost(
        projectId,
        event.thread.title,
        event.thread.body,
      );
      mapping = {
        threadKey: event.threadKey,
        postId: post.postId,
        projectId,
      };
      this.store.insertThread(mapping);
    }

    if (event.kind === 'comment') {
      await this.flowClient.createComment(
        mapping.postId,
        event.comment.body,
      );
    }

    this.store.insertDelivery(event.source, event.deliveryId);
  }
}
