import { Injectable } from '@nestjs/common';

import { GiteaEventRenderer } from './gitea-event.mapper';
import {
  GiteaCommentEvent,
  GiteaIssueData,
  GiteaOpenedEvent,
  GiteaPersonData,
  GiteaPullRequestData,
  GiteaRepositoryData,
} from './gitea.types';

const MAX_TITLE_LENGTH = 200;
const MAX_CONTENT_LENGTH = 10_000;
const MAX_PULL_REQUEST_BODY_LENGTH = 500;
const MAX_GENERAL_COMMENT_LENGTH = 1_000;

function truncate(value: string, maximumLength: number): string {
  return Array.from(value).slice(0, maximumLength).join('');
}

function displayName(person: GiteaPersonData): string {
  return person.fullName.trim().length > 0 ? person.fullName : person.login;
}

function withOptionalContent(prefix: string, content: string): string {
  return content.trim().length > 0 ? `${prefix}\n\n${content}` : prefix;
}

@Injectable()
export class GiteaTemplates implements GiteaEventRenderer {
  renderThread(event: GiteaOpenedEvent): {
    title: string;
    body: string;
  } {
    return this.pullRequestAnchor(event.repository, event.pullRequest);
  }

  renderComment(event: GiteaCommentEvent): {
    thread: { title: string; body: string };
    comment: { body: string };
  } {
    const thread =
      event.type === 'general-comment'
        ? this.issueAnchor(event.repository, event.issue)
        : this.pullRequestAnchor(event.repository, event.pullRequest);
    let body: string;

    switch (event.type) {
      case 'reopened':
        body = `♻️ ${displayName(event.sender)}님이 다시 열었습니다.`;
        break;
      case 'merged':
        body = `🔀 ${displayName(event.sender)}님이 머지했습니다.`;
        break;
      case 'closed':
        body = `⛔ ${displayName(event.sender)}님이 닫았습니다.`;
        break;
      case 'reviewer-requested':
        body = `👀 ${displayName(event.sender)}님이 ${displayName(event.requestedReviewer)}님에게 리뷰를 요청했습니다.`;
        break;
      case 'review-approved':
        body = `✅ ${displayName(event.sender)}님이 승인했습니다.`;
        break;
      case 'review-rejected':
        body = withOptionalContent(
          `🔄 ${displayName(event.sender)}님이 변경을 요청했습니다.`,
          event.review.content,
        );
        break;
      case 'review-comment':
        body = withOptionalContent(
          `💬 ${displayName(event.sender)}님의 리뷰 코멘트:`,
          event.review.content,
        );
        break;
      case 'general-comment':
        body = [
          `💬 ${displayName(event.sender)}:`,
          '',
          truncate(event.comment.body, MAX_GENERAL_COMMENT_LENGTH),
          '',
          event.comment.htmlUrl,
        ].join('\n');
        break;
    }

    return {
      thread,
      comment: { body: truncate(body, MAX_CONTENT_LENGTH) },
    };
  }

  private pullRequestAnchor(
    repository: GiteaRepositoryData,
    pullRequest: GiteaPullRequestData,
  ): { title: string; body: string } {
    const body = [
      `작성자: ${displayName(pullRequest.user)}`,
      `브랜치: ${pullRequest.headRef} → ${pullRequest.baseRef}`,
      `링크: ${pullRequest.htmlUrl}`,
    ];

    if (pullRequest.body.trim().length > 0) {
      body.push(
        '',
        truncate(pullRequest.body, MAX_PULL_REQUEST_BODY_LENGTH),
      );
    }

    return {
      title: truncate(
        `[${repository.fullName}] PR #${pullRequest.number} · ${pullRequest.title}`,
        MAX_TITLE_LENGTH,
      ),
      body: truncate(body.join('\n'), MAX_CONTENT_LENGTH),
    };
  }

  private issueAnchor(
    repository: GiteaRepositoryData,
    issue: GiteaIssueData,
  ): { title: string; body: string } {
    return {
      title: truncate(
        `[${repository.fullName}] #${issue.number} · ${issue.title}`,
        MAX_TITLE_LENGTH,
      ),
      body: truncate(
        [
          `작성자: ${displayName(issue.user)}`,
          `링크: ${issue.htmlUrl}`,
        ].join('\n'),
        MAX_CONTENT_LENGTH,
      ),
    };
  }
}
