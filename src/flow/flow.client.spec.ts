import { ConfigService } from '@nestjs/config';

import { FlowClient, FlowClientError } from './flow.client';

const FLOW_API_KEY = 'test-flow-secret-value';
const FLOW_BASE_URL = 'https://flow.invalid/';

function createClient(): FlowClient {
  return new FlowClient(
    new ConfigService({
      flowApiKey: FLOW_API_KEY,
      flowBaseUrl: FLOW_BASE_URL,
    }),
  );
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json' },
    status,
  });
}

function successEnvelope(data: Record<string, unknown> = {}): unknown {
  return {
    response: {
      success: true,
      code: 200,
      message: 'success',
      data,
    },
  };
}

function failureEnvelope(
  code = 'FLOW_ERROR',
  message = 'Flow request failed',
): unknown {
  return {
    response: {
      success: false,
      code: 500,
      message: 'error',
      error: { code, message },
    },
  };
}

describe('FlowClient', () => {
  let fetchMock: jest.SpiedFunction<typeof fetch>;

  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('creates a post with the exact path, headers, minimal body, and returns its ID', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(successEnvelope({ postId: '456' })),
    );

    await expect(
      createClient().createPost('123', 'A title', 'A body'),
    ).resolves.toEqual({ postId: '456' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://flow.invalid/user/posts/projects/123',
      expect.objectContaining({
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-flow-api-key': FLOW_API_KEY,
        },
        body: JSON.stringify({ title: 'A title', contents: 'A body' }),
        signal: expect.any(AbortSignal),
      }),
    );
  });

  it('creates a comment with the exact path, headers, and minimal body', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        successEnvelope({ projectId: '123', postId: '456', commentId: '789' }),
      ),
    );

    await expect(
      createClient().createComment('456', 'A comment'),
    ).resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://flow.invalid/user/comments/456',
      expect.objectContaining({
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-flow-api-key': FLOW_API_KEY,
        },
        body: JSON.stringify({ contents: 'A comment' }),
        signal: expect.any(AbortSignal),
      }),
    );
  });

  it.each([
    ['success false', { response: { success: false, code: 200, message: 'no' } }],
    ['missing response', {}],
    ['missing response data', { response: { success: true, code: 200, message: 'ok' } }],
    [
      'malformed response metadata',
      { response: { success: true, code: '200', message: 'ok', data: {} } },
    ],
  ])('rejects a 2xx %s envelope', async (_case, payload) => {
    fetchMock.mockResolvedValue(jsonResponse(payload));

    await expect(
      createClient().createComment('456', 'A comment'),
    ).rejects.toThrow(FlowClientError);
  });

  it('rejects a successful post envelope without a post ID', async () => {
    fetchMock.mockResolvedValue(jsonResponse(successEnvelope()));

    await expect(
      createClient().createPost('123', 'A title', 'A body'),
    ).rejects.toMatchObject({
      message: expect.stringContaining('missing a valid postId'),
      status: 200,
    });
  });

  it.each([429, 503])(
    'waits one second and retries HTTP %s exactly once',
    async (status) => {
      jest.useFakeTimers();
      fetchMock
        .mockResolvedValueOnce(jsonResponse(failureEnvelope(), status))
        .mockResolvedValueOnce(
          jsonResponse(successEnvelope({ postId: '456' })),
        );

      const result = createClient().createPost('123', 'A title', 'A body');
      await Promise.resolve();
      await Promise.resolve();

      expect(fetchMock).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(999);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(1);

      await expect(result).resolves.toEqual({ postId: '456' });
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock.mock.calls[0]?.[1]?.signal).not.toBe(
        fetchMock.mock.calls[1]?.[1]?.signal,
      );
    },
  );

  it('throws after one retry when the retryable response persists', async () => {
    jest.useFakeTimers();
    fetchMock.mockResolvedValue(jsonResponse(failureEnvelope(), 500));

    const result = createClient().createComment('456', 'A comment');
    const rejection = expect(result).rejects.toMatchObject({
      status: 500,
      finalAttempt: true,
      operation: 'comment',
    });

    await jest.advanceTimersByTimeAsync(1_000);
    await rejection;
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry a non-429 4xx response', async () => {
    fetchMock.mockResolvedValue(jsonResponse(failureEnvelope(), 400));

    await expect(
      createClient().createComment('456', 'A comment'),
    ).rejects.toMatchObject({ status: 400, finalAttempt: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('adds a project-membership hint to 403 errors', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(failureEnvelope('FORBIDDEN_ERROR', 'Forbidden'), 403),
    );

    await expect(
      createClient().createPost('123', 'A title', 'A body'),
    ).rejects.toThrow(/API key owner.*target project/i);
  });

  it('times out an attempt after ten seconds without retrying', async () => {
    jest.useFakeTimers();
    fetchMock.mockImplementation((_input, init) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('aborted', 'AbortError'));
        });
      });
    });

    const result = createClient().createComment('456', 'A comment');
    const rejection = expect(result).rejects.toThrow(/timed out after 10000ms/i);

    await jest.advanceTimersByTimeAsync(9_999);
    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(false);
    await jest.advanceTimersByTimeAsync(1);

    await rejection;
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('gives each retry attempt a fresh ten-second timeout budget', async () => {
    jest.useFakeTimers();
    fetchMock
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            setTimeout(
              () => resolve(jsonResponse(failureEnvelope(), 500)),
              9_000,
            );
          }),
      )
      .mockImplementationOnce((_input, init) => {
        return new Promise((resolve, reject) => {
          const responseTimer = setTimeout(
            () => resolve(jsonResponse(successEnvelope({ postId: '456' }))),
            9_000,
          );
          init?.signal?.addEventListener('abort', () => {
            clearTimeout(responseTimer);
            reject(new DOMException('aborted', 'AbortError'));
          });
        });
      });

    const result = createClient().createPost('123', 'A title', 'A body');
    await jest.advanceTimersByTimeAsync(19_000);

    await expect(result).resolves.toEqual({ postId: '456' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('redacts the API key from response and transport errors', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(
          failureEnvelope('AUTH_ERROR', `Rejected ${FLOW_API_KEY}`),
          401,
        ),
      )
      .mockRejectedValueOnce(new Error(`Transport exposed ${FLOW_API_KEY}`));

    const client = createClient();
    const responseError = await client
      .createComment('456', 'A comment')
      .catch((error: unknown) => error);
    const transportError = await client
      .createComment('456', 'A comment')
      .catch((error: unknown) => error);

    expect(responseError).toBeInstanceOf(FlowClientError);
    expect(transportError).toBeInstanceOf(FlowClientError);
    expect(JSON.stringify(responseError)).not.toContain(FLOW_API_KEY);
    expect(JSON.stringify(transportError)).not.toContain(FLOW_API_KEY);
    expect(String(responseError)).not.toContain(FLOW_API_KEY);
    expect(String(transportError)).not.toContain(FLOW_API_KEY);
  });
});
