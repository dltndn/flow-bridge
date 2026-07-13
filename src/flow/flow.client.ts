import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface FlowPostRef {
  postId: string;
}

type FlowOperation = 'post' | 'comment';

interface FlowSuccessEnvelope {
  response: {
    success: true;
    code: number;
    message: string;
    data: Record<string, unknown>;
  };
}

interface AttemptResult {
  status: number;
  payload: unknown;
}

interface SuccessfulResult {
  status: number;
  envelope: FlowSuccessEnvelope;
}

export class FlowClientError extends Error {
  readonly name = 'FlowClientError';

  constructor(
    message: string,
    readonly operation: FlowOperation,
    readonly finalAttempt: boolean,
    readonly status?: number,
    readonly flowCode?: string,
    readonly flowMessage?: string,
  ) {
    super(message);
  }
}

const ATTEMPT_TIMEOUT_MS = 10_000;
const RETRY_DELAY_MS = 1_000;
const MAX_ATTEMPTS = 2;
const MAX_DIAGNOSTIC_LENGTH = 500;

@Injectable()
export class FlowClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;

  constructor(private readonly configService: ConfigService) {
    this.baseUrl = this.configService
      .getOrThrow<string>('flowBaseUrl')
      .replace(/\/+$/, '');
    this.apiKey = this.configService.getOrThrow<string>('flowApiKey');
  }

  async createPost(
    projectId: string,
    title: string,
    body: string,
  ): Promise<FlowPostRef> {
    const result = await this.request(
      'post',
      `/user/posts/projects/${encodeURIComponent(projectId)}`,
      { title, contents: body },
    );
    const postId = result.envelope.response.data.postId;

    if (typeof postId !== 'string' || postId.trim().length === 0) {
      throw new FlowClientError(
        'Flow post response is missing a valid postId',
        'post',
        true,
        result.status,
      );
    }

    return { postId };
  }

  async createComment(postId: string, body: string): Promise<void> {
    await this.request(
      'comment',
      `/user/comments/${encodeURIComponent(postId)}`,
      { contents: body },
    );
  }

  private async request(
    operation: FlowOperation,
    path: string,
    body: Record<string, string>,
  ): Promise<SuccessfulResult> {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      const result = await this.performAttempt(operation, path, body);
      const retryable = result.status === 429 || result.status >= 500;

      if (retryable && attempt < MAX_ATTEMPTS) {
        await this.delay(RETRY_DELAY_MS);
        continue;
      }

      if (result.status < 200 || result.status >= 300) {
        throw this.responseError(operation, result, true);
      }

      if (!isSuccessEnvelope(result.payload)) {
        throw this.responseError(
          operation,
          result,
          true,
          'Flow response has a malformed or unsuccessful envelope',
        );
      }

      return { status: result.status, envelope: result.payload };
    }

    throw new FlowClientError(
      'Flow request exhausted its attempts',
      operation,
      true,
    );
  }

  private async performAttempt(
    operation: FlowOperation,
    path: string,
    body: Record<string, string>,
  ): Promise<AttemptResult> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS);

    try {
      const response = await fetch(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-flow-api-key': this.apiKey,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      let payload: unknown;

      try {
        payload = await response.json();
      } catch {
        payload = undefined;
      }

      return { status: response.status, payload };
    } catch {
      if (controller.signal.aborted) {
        throw new FlowClientError(
          `Flow ${operation} request timed out after ${ATTEMPT_TIMEOUT_MS}ms`,
          operation,
          true,
        );
      }

      throw new FlowClientError(
        `Flow ${operation} request failed before receiving an HTTP response`,
        operation,
        true,
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  private responseError(
    operation: FlowOperation,
    result: AttemptResult,
    finalAttempt: boolean,
    fallbackMessage = 'Flow request failed',
  ): FlowClientError {
    const error = extractFlowError(result.payload);
    const flowCode = this.sanitize(error.code);
    const flowMessage = this.sanitize(error.message);
    const details = [
      `Flow ${operation} request failed with HTTP ${result.status}`,
      flowCode === undefined ? undefined : `code ${flowCode}`,
      flowMessage === undefined ? fallbackMessage : flowMessage,
      result.status === 403
        ? 'Confirm that the Flow API key owner participates in the target project'
        : undefined,
      `final attempt: ${finalAttempt}`,
    ].filter((part): part is string => part !== undefined);

    return new FlowClientError(
      details.join('; '),
      operation,
      finalAttempt,
      result.status,
      flowCode,
      flowMessage,
    );
  }

  private sanitize(value: string | undefined): string | undefined {
    if (value === undefined) {
      return undefined;
    }

    return value
      .replaceAll(this.apiKey, '[REDACTED]')
      .slice(0, MAX_DIAGNOSTIC_LENGTH);
  }

  private delay(milliseconds: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isSuccessEnvelope(value: unknown): value is FlowSuccessEnvelope {
  if (!isRecord(value) || !isRecord(value.response)) {
    return false;
  }

  const response = value.response;

  return (
    response.success === true &&
    typeof response.code === 'number' &&
    Number.isFinite(response.code) &&
    typeof response.message === 'string' &&
    isRecord(response.data)
  );
}

function extractFlowError(payload: unknown): {
  code?: string;
  message?: string;
} {
  if (
    !isRecord(payload) ||
    !isRecord(payload.response) ||
    !isRecord(payload.response.error)
  ) {
    return {};
  }

  const error = payload.response.error;

  return {
    code: typeof error.code === 'string' ? error.code : undefined,
    message: typeof error.message === 'string' ? error.message : undefined,
  };
}
