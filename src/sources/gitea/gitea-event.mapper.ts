import { BadRequestException } from '@nestjs/common';
import { createHash } from 'node:crypto';

import { BridgeEvent } from '../../bridge/bridge-event';
import {
  GiteaCommentData,
  GiteaCommentEvent,
  GiteaIssueData,
  GiteaOpenedEvent,
  GiteaPersonData,
  GiteaPullRequestData,
  GiteaRecognizedEvent,
  GiteaRepositoryData,
  GiteaReviewData,
} from './gitea.types';

type JsonRecord = Record<string, unknown>;

const reviewTypes = {
  pull_request_review_approved: 'review-approved',
  pull_request_review_rejected: 'review-rejected',
  pull_request_review_comment: 'review-comment',
} as const;

export interface GiteaDeliveryContext {
  rawBody: Buffer;
  deliveryId?: string;
}

export interface GiteaEventRenderer {
  renderThread(event: GiteaOpenedEvent): {
    title: string;
    body: string;
  };
  renderComment(event: GiteaCommentEvent): {
    thread: {
      title: string;
      body: string;
    };
    comment: {
      body: string;
    };
  };
}

export class GiteaPayloadValidationError extends BadRequestException {
  constructor() {
    super('Invalid Gitea webhook payload');
  }
}

function invalidPayload(): never {
  throw new GiteaPayloadValidationError();
}

function record(value: unknown): JsonRecord | undefined {
  if (value === null || Array.isArray(value) || typeof value !== 'object') {
    return undefined;
  }

  return value as JsonRecord;
}

function requiredRecord(value: unknown): JsonRecord {
  return record(value) ?? invalidPayload();
}

function requiredString(
  value: unknown,
  options: { allowEmpty?: boolean } = {},
): string {
  if (
    typeof value !== 'string' ||
    (!options.allowEmpty && value.trim().length === 0)
  ) {
    return invalidPayload();
  }

  return value;
}

function requiredNumber(value: unknown): number {
  if (!Number.isSafeInteger(value) || (value as number) < 1) {
    return invalidPayload();
  }

  return value as number;
}

function requiredBoolean(value: unknown): boolean {
  if (typeof value !== 'boolean') {
    return invalidPayload();
  }

  return value;
}

function parsePerson(value: unknown): GiteaPersonData {
  const person = requiredRecord(value);

  return {
    login: requiredString(person.login),
    fullName: requiredString(person.full_name, { allowEmpty: true }),
  };
}

function parseRepository(value: unknown): GiteaRepositoryData {
  const repository = requiredRecord(value);

  return { fullName: requiredString(repository.full_name) };
}

function parsePullRequest(value: unknown): GiteaPullRequestData {
  const pullRequest = requiredRecord(value);
  const head = requiredRecord(pullRequest.head);
  const base = requiredRecord(pullRequest.base);

  return {
    number: requiredNumber(pullRequest.number),
    title: requiredString(pullRequest.title),
    body: requiredString(pullRequest.body, { allowEmpty: true }),
    htmlUrl: requiredString(pullRequest.html_url),
    user: parsePerson(pullRequest.user),
    merged: requiredBoolean(pullRequest.merged),
    headRef: requiredString(head.ref),
    baseRef: requiredString(base.ref),
  };
}

function parseIssue(value: unknown): GiteaIssueData {
  const issue = requiredRecord(value);

  return {
    number: requiredNumber(issue.number),
    title: requiredString(issue.title),
    htmlUrl: requiredString(issue.html_url),
    user: parsePerson(issue.user),
  };
}

function parseComment(value: unknown): GiteaCommentData {
  const comment = requiredRecord(value);

  return {
    body: requiredString(comment.body, { allowEmpty: true }),
    htmlUrl: requiredString(comment.html_url),
    user: parsePerson(comment.user),
  };
}

function parseReview(
  value: unknown,
  type: keyof typeof reviewTypes,
): GiteaReviewData {
  const review = requiredRecord(value);

  return {
    type,
    content: requiredString(review.content, { allowEmpty: true }),
  };
}

function common(payload: JsonRecord): {
  repository: GiteaRepositoryData;
  sender: GiteaPersonData;
} {
  return {
    repository: parseRepository(payload.repository),
    sender: parsePerson(payload.sender),
  };
}

function recognize(payload: unknown): GiteaRecognizedEvent | null {
  const value = record(payload);

  if (!value || typeof value.action !== 'string') {
    return null;
  }

  const pullRequest = record(value.pull_request);
  const isPullRequestAction =
    value.action === 'opened' ||
    value.action === 'reopened' ||
    value.action === 'closed';

  if (
    isPullRequestAction &&
    value.pull_request !== undefined &&
    value.pull_request !== null &&
    !pullRequest
  ) {
    return invalidPayload();
  }

  if (value.action === 'opened' && pullRequest) {
    return {
      type: 'opened',
      ...common(value),
      pullRequest: parsePullRequest(pullRequest),
    };
  }

  if (value.action === 'reopened' && pullRequest) {
    return {
      type: 'reopened',
      ...common(value),
      pullRequest: parsePullRequest(pullRequest),
    };
  }

  if (value.action === 'closed' && pullRequest) {
    const parsedPullRequest = parsePullRequest(pullRequest);

    if (parsedPullRequest.merged) {
      return {
        type: 'merged',
        ...common(value),
        pullRequest: parsedPullRequest,
      };
    }

    return {
      type: 'closed',
      ...common(value),
      pullRequest: parsedPullRequest,
    };
  }

  if (value.action === 'review_requested') {
    return {
      type: 'reviewer-requested',
      ...common(value),
      pullRequest: parsePullRequest(value.pull_request),
      requestedReviewer: parsePerson(value.requested_reviewer),
    };
  }

  if (value.action === 'review_request_removed') {
    return null;
  }

  if (value.action === 'reviewed') {
    const review = record(value.review);

    if (!review) {
      return invalidPayload();
    }

    const reviewType = requiredString(review.type);

    if (!(reviewType in reviewTypes)) {
      return null;
    }

    const type = reviewType as keyof typeof reviewTypes;

    return {
      type: reviewTypes[type],
      ...common(value),
      pullRequest: parsePullRequest(value.pull_request),
      review: parseReview(review, type),
    };
  }

  if (value.action === 'created') {
    const issue = record(value.issue);
    const comment = record(value.comment);
    const hasIssue = value.issue !== undefined && value.issue !== null;
    const hasComment = value.comment !== undefined && value.comment !== null;

    if (hasIssue || hasComment) {
      if (!issue || !comment) {
        return invalidPayload();
      }

      const event: GiteaCommentEvent = {
        type: 'general-comment',
        ...common(value),
        issue: parseIssue(issue),
        comment: parseComment(comment),
        isPull: requiredBoolean(value.is_pull),
      };

      if (value.pull_request !== undefined && value.pull_request !== null) {
        event.pullRequest = parsePullRequest(value.pull_request);
      }

      return event;
    }
  }

  return null;
}

function deliveryId(context: GiteaDeliveryContext): string {
  if (
    typeof context.deliveryId === 'string' &&
    context.deliveryId.trim().length > 0
  ) {
    return context.deliveryId;
  }

  if (!Buffer.isBuffer(context.rawBody)) {
    return invalidPayload();
  }

  return createHash('sha256').update(context.rawBody).digest('hex');
}

export function mapGiteaEvent(
  payload: unknown,
  context: GiteaDeliveryContext,
  renderer: GiteaEventRenderer,
): BridgeEvent | null {
  const event = recognize(payload);

  if (!event) {
    return null;
  }

  const base = {
    source: 'gitea',
    deliveryId: deliveryId(context),
    routingKey: event.repository.fullName,
  } as const;

  if (event.type === 'opened') {
    return {
      ...base,
      threadKey: `gitea:${event.repository.fullName}:${event.pullRequest.number}`,
      kind: 'thread',
      thread: renderer.renderThread(event),
    };
  }

  const number =
    event.type === 'general-comment'
      ? event.issue.number
      : event.pullRequest.number;
  const rendered = renderer.renderComment(event);

  return {
    ...base,
    threadKey: `gitea:${event.repository.fullName}:${number}`,
    kind: 'comment',
    thread: rendered.thread,
    comment: rendered.comment,
  };
}
