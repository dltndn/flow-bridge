import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';

import { FlowClient } from '../flow/flow.client';
import { BridgeModule } from './bridge.module';
import { BridgeEvent } from './bridge-event';
import { BridgeService } from './bridge.service';
import { ThreadStore } from './thread-store';

function assertBridgeEventContract(): void {
  // @ts-expect-error Comment events require lazy-anchor thread material.
  const commentWithoutThread: BridgeEvent = {
    source: 'source-a',
    deliveryId: 'delivery-1',
    routingKey: 'owner/repo',
    threadKey: 'source-a:owner/repo:7',
    kind: 'comment',
    comment: { body: 'Comment body' },
  };
  // @ts-expect-error Thread events cannot contain comment material.
  const threadWithComment: BridgeEvent = {
    source: 'source-a',
    deliveryId: 'delivery-2',
    routingKey: 'owner/repo',
    threadKey: 'source-a:owner/repo:7',
    kind: 'thread',
    thread: { title: 'Thread title', body: 'Thread body' },
    comment: { body: 'Comment body' },
  };

  void commentWithoutThread;
  void threadWithComment;
}

describe('BridgeService', () => {
  const stores: ThreadStore[] = [];

  afterEach(() => {
    for (const store of stores.splice(0)) {
      store.onApplicationShutdown();
    }
  });

  function createHarness() {
    const store = new ThreadStore(':memory:');
    stores.push(store);
    const flow = {
      createPost: jest.fn(),
      createComment: jest.fn(),
    };
    const config = new ConfigService({
      flowDefaultProjectId: 'default-project',
      flowProjectMap: {
        'mapped/repo': 'mapped-project',
      },
    });
    const service = new BridgeService(
      store,
      flow as unknown as FlowClient,
      config,
    );

    return { flow, service, store };
  }

  function threadEvent(
    overrides: Partial<BridgeEvent> = {},
  ): BridgeEvent {
    return {
      source: 'source-a',
      deliveryId: 'delivery-1',
      routingKey: 'mapped/repo',
      threadKey: 'source-a:mapped/repo:7',
      kind: 'thread',
      thread: {
        title: 'Thread title',
        body: 'Thread body',
      },
      ...overrides,
    } as BridgeEvent;
  }

  function commentEvent(
    overrides: Partial<BridgeEvent> = {},
  ): BridgeEvent {
    return {
      source: 'source-a',
      deliveryId: 'delivery-1',
      routingKey: 'mapped/repo',
      threadKey: 'source-a:mapped/repo:7',
      kind: 'comment',
      thread: {
        title: 'Thread title',
        body: 'Thread body',
      },
      comment: {
        body: 'Comment body',
      },
      ...overrides,
    } as BridgeEvent;
  }

  it('creates one mapped-project anchor and records a new thread delivery', async () => {
    const { flow, service, store } = createHarness();
    flow.createPost.mockResolvedValue({ postId: 'post-1' });

    await service.dispatch(threadEvent());

    expect(flow.createPost).toHaveBeenCalledWith(
      'mapped-project',
      'Thread title',
      'Thread body',
    );
    expect(flow.createComment).not.toHaveBeenCalled();
    expect(store.findThread('source-a:mapped/repo:7')).toEqual({
      threadKey: 'source-a:mapped/repo:7',
      postId: 'post-1',
      projectId: 'mapped-project',
    });
    expect(store.hasDelivery('source-a', 'delivery-1')).toBe(true);
  });

  it('records a repeated thread event without another Flow write', async () => {
    const { flow, service, store } = createHarness();
    store.insertThread({
      threadKey: 'source-a:mapped/repo:7',
      postId: 'post-1',
      projectId: 'mapped-project',
    });

    await service.dispatch(threadEvent());

    expect(flow.createPost).not.toHaveBeenCalled();
    expect(flow.createComment).not.toHaveBeenCalled();
    expect(store.hasDelivery('source-a', 'delivery-1')).toBe(true);
  });

  it('creates only a comment when its thread mapping exists', async () => {
    const { flow, service, store } = createHarness();
    store.insertThread({
      threadKey: 'source-a:mapped/repo:7',
      postId: 'post-1',
      projectId: 'mapped-project',
    });
    flow.createComment.mockResolvedValue(undefined);

    await service.dispatch(commentEvent());

    expect(flow.createPost).not.toHaveBeenCalled();
    expect(flow.createComment).toHaveBeenCalledWith('post-1', 'Comment body');
    expect(store.hasDelivery('source-a', 'delivery-1')).toBe(true);
  });

  it('creates and stores a default-project anchor before a lazy comment', async () => {
    const { flow, service, store } = createHarness();
    flow.createPost.mockResolvedValue({ postId: 'post-1' });
    flow.createComment.mockImplementation(async () => {
      expect(store.findThread('source-a:unmapped/repo:7')).toEqual({
        threadKey: 'source-a:unmapped/repo:7',
        postId: 'post-1',
        projectId: 'default-project',
      });
      expect(store.hasDelivery('source-a', 'delivery-1')).toBe(false);
    });

    await service.dispatch(
      commentEvent({
        routingKey: 'unmapped/repo',
        threadKey: 'source-a:unmapped/repo:7',
      }),
    );

    expect(flow.createPost).toHaveBeenCalledWith(
      'default-project',
      'Thread title',
      'Thread body',
    );
    expect(flow.createComment).toHaveBeenCalledWith('post-1', 'Comment body');
    expect(store.hasDelivery('source-a', 'delivery-1')).toBe(true);
  });

  it('skips all work for a completed duplicate delivery', async () => {
    const { flow, service, store } = createHarness();
    store.insertDelivery('source-a', 'delivery-1');
    const findThread = jest.spyOn(store, 'findThread');

    await service.dispatch(commentEvent());

    expect(findThread).not.toHaveBeenCalled();
    expect(flow.createPost).not.toHaveBeenCalled();
    expect(flow.createComment).not.toHaveBeenCalled();
  });

  it('does not save a thread mapping or delivery when anchor creation fails', async () => {
    const { flow, service, store } = createHarness();
    flow.createPost.mockRejectedValue(new Error('post failed'));

    await expect(service.dispatch(threadEvent())).rejects.toThrow('post failed');

    expect(store.findThread('source-a:mapped/repo:7')).toBeNull();
    expect(store.hasDelivery('source-a', 'delivery-1')).toBe(false);
  });

  it('does not save a delivery when an existing-thread comment fails', async () => {
    const { flow, service, store } = createHarness();
    store.insertThread({
      threadKey: 'source-a:mapped/repo:7',
      postId: 'post-1',
      projectId: 'mapped-project',
    });
    flow.createComment.mockRejectedValue(new Error('comment failed'));

    await expect(service.dispatch(commentEvent())).rejects.toThrow(
      'comment failed',
    );

    expect(store.hasDelivery('source-a', 'delivery-1')).toBe(false);
  });

  it('reuses a saved lazy anchor when the failed comment is resent', async () => {
    const { flow, service, store } = createHarness();
    flow.createPost.mockResolvedValue({ postId: 'post-1' });
    flow.createComment
      .mockRejectedValueOnce(new Error('comment failed'))
      .mockResolvedValueOnce(undefined);
    const event = commentEvent();

    await expect(service.dispatch(event)).rejects.toThrow('comment failed');

    expect(store.findThread(event.threadKey)).toEqual({
      threadKey: event.threadKey,
      postId: 'post-1',
      projectId: 'mapped-project',
    });
    expect(store.hasDelivery(event.source, event.deliveryId)).toBe(false);

    await service.dispatch(event);

    expect(flow.createPost).toHaveBeenCalledTimes(1);
    expect(flow.createComment).toHaveBeenCalledTimes(2);
    expect(store.hasDelivery(event.source, event.deliveryId)).toBe(true);
  });

  it('serializes complete dispatch operations through one promise chain', async () => {
    const { flow, service, store } = createHarness();
    let resolveFirstPost!: (value: { postId: string }) => void;
    const firstPost = new Promise<{ postId: string }>((resolve) => {
      resolveFirstPost = resolve;
    });
    flow.createPost
      .mockReturnValueOnce(firstPost)
      .mockImplementationOnce(async () => {
        expect(store.hasDelivery('source-a', 'delivery-1')).toBe(true);
        return { postId: 'post-2' };
      });

    const firstDispatch = service.dispatch(threadEvent());
    const secondDispatch = service.dispatch(
      threadEvent({
        deliveryId: 'delivery-2',
        threadKey: 'source-a:mapped/repo:8',
      }),
    );
    await Promise.resolve();

    expect(flow.createPost).toHaveBeenCalledTimes(1);

    resolveFirstPost({ postId: 'post-1' });
    await firstDispatch;
    await secondDispatch;

    expect(flow.createPost).toHaveBeenCalledTimes(2);
    expect(flow.createPost.mock.invocationCallOrder[0]).toBeLessThan(
      flow.createPost.mock.invocationCallOrder[1],
    );
  });

  it('continues queued work after a rejected dispatch', async () => {
    const { flow, service, store } = createHarness();
    let rejectFirstPost!: (reason: Error) => void;
    const firstPost = new Promise<{ postId: string }>((_resolve, reject) => {
      rejectFirstPost = reject;
    });
    flow.createPost
      .mockReturnValueOnce(firstPost)
      .mockResolvedValueOnce({ postId: 'post-2' });

    const firstDispatch = service.dispatch(threadEvent());
    const secondEvent = threadEvent({
      deliveryId: 'delivery-2',
      threadKey: 'source-a:mapped/repo:8',
    });
    const secondDispatch = service.dispatch(secondEvent);
    await Promise.resolve();
    expect(flow.createPost).toHaveBeenCalledTimes(1);

    rejectFirstPost(new Error('post failed'));
    await expect(firstDispatch).rejects.toThrow('post failed');
    await expect(secondDispatch).resolves.toBeUndefined();

    expect(flow.createPost).toHaveBeenCalledTimes(2);
    expect(store.hasDelivery(secondEvent.source, secondEvent.deliveryId)).toBe(
      true,
    );
  });

  it('is resolved as a singleton through BridgeModule dependency injection', async () => {
    const flow = {
      createPost: jest.fn(),
      createComment: jest.fn(),
    };
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          ignoreEnvFile: true,
          isGlobal: true,
          load: [
            () => ({
              dbPath: ':memory:',
              flowApiKey: 'test-flow-api-key',
              flowBaseUrl: 'https://flow.invalid',
              flowDefaultProjectId: 'default-project',
              flowProjectMap: {},
            }),
          ],
        }),
        BridgeModule,
      ],
    })
      .overrideProvider(FlowClient)
      .useValue(flow)
      .compile();

    try {
      expect(moduleRef.get(BridgeService)).toBe(
        moduleRef.get(BridgeService),
      );
    } finally {
      await moduleRef.close();
    }
  });
});
