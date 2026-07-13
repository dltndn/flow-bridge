import { GiteaTemplates } from './gitea-templates';
import {
  GiteaCommentEvent,
  GiteaOpenedEvent,
  GiteaPersonData,
  GiteaPullRequestData,
} from './gitea.types';

function codePointLength(value: string): number {
  return Array.from(value).length;
}

function mixedText(length: number): string {
  return Array.from({ length }, (_, index) =>
    index % 2 === 0 ? '한' : '😀',
  ).join('');
}

function hasLoneSurrogate(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const codeUnit = value.charCodeAt(index);

    if (codeUnit >= 0xd800 && codeUnit <= 0xdbff) {
      const next = value.charCodeAt(index + 1);

      if (!(next >= 0xdc00 && next <= 0xdfff)) {
        return true;
      }

      index += 1;
    } else if (codeUnit >= 0xdc00 && codeUnit <= 0xdfff) {
      return true;
    }
  }

  return false;
}

function person(
  login: string,
  fullName: string = `${login} name`,
): GiteaPersonData {
  return { login, fullName };
}

function pullRequest(
  overrides: Partial<GiteaPullRequestData> = {},
): GiteaPullRequestData {
  return {
    number: 42,
    title: 'Ship the bridge',
    body: 'Pull request details',
    htmlUrl: 'https://git.example.test/owner/repo/pulls/42',
    user: person('author', 'Author Name'),
    merged: false,
    headRef: 'feature/bridge',
    baseRef: 'main',
    ...overrides,
  };
}

function opened(
  pullRequestOverrides: Partial<GiteaPullRequestData> = {},
): GiteaOpenedEvent {
  return {
    type: 'opened',
    repository: { fullName: 'owner/repo' },
    sender: person('sender', 'Sender Name'),
    pullRequest: pullRequest(pullRequestOverrides),
  };
}

function commentEvent(
  type:
    | 'reopened'
    | 'merged'
    | 'closed'
    | 'review-approved'
    | 'review-rejected'
    | 'review-comment',
  content = 'Please adjust this section.',
): GiteaCommentEvent {
  const base = {
    repository: { fullName: 'owner/repo' },
    sender: person('reviewer', 'Review Person'),
    pullRequest: pullRequest(),
  };

  if (
    type === 'review-approved' ||
    type === 'review-rejected' ||
    type === 'review-comment'
  ) {
    return {
      ...base,
      type,
      review: {
        type:
          type === 'review-approved'
            ? 'pull_request_review_approved'
            : type === 'review-rejected'
              ? 'pull_request_review_rejected'
              : 'pull_request_review_comment',
        content,
      },
    };
  }

  return { ...base, type } as GiteaCommentEvent;
}

describe('GiteaTemplates', () => {
  const templates = new GiteaTemplates();

  it('renders the exact pull request anchor template', () => {
    expect(templates.renderThread(opened())).toEqual({
      title: '[owner/repo] PR #42 · Ship the bridge',
      body: [
        '작성자: Author Name',
        '브랜치: feature/bridge → main',
        '링크: https://git.example.test/owner/repo/pulls/42',
        '',
        'Pull request details',
      ].join('\n'),
    });
  });

  it.each([
    ['reopened', '♻️ Review Person님이 다시 열었습니다.'],
    ['merged', '🔀 Review Person님이 머지했습니다.'],
    ['closed', '⛔ Review Person님이 닫았습니다.'],
    ['review-approved', '✅ Review Person님이 승인했습니다.'],
    [
      'review-rejected',
      '🔄 Review Person님이 변경을 요청했습니다.\n\nPlease adjust this section.',
    ],
    [
      'review-comment',
      '💬 Review Person님의 리뷰 코멘트:\n\nPlease adjust this section.',
    ],
  ] as const)('renders the exact %s comment', (type, expected) => {
    expect(templates.renderComment(commentEvent(type)).comment.body).toBe(
      expected,
    );
  });

  it('renders the exact reviewer-requested comment', () => {
    const event: GiteaCommentEvent = {
      type: 'reviewer-requested',
      repository: { fullName: 'owner/repo' },
      sender: person('sender', 'Sender Name'),
      pullRequest: pullRequest(),
      requestedReviewer: person('reviewer', 'Reviewer Name'),
    };

    expect(templates.renderComment(event).comment.body).toBe(
      '👀 Sender Name님이 Reviewer Name님에게 리뷰를 요청했습니다.',
    );
  });

  it('renders the documented issue anchor and general comment with visible URLs', () => {
    const event: GiteaCommentEvent = {
      type: 'general-comment',
      repository: { fullName: 'owner/repo' },
      sender: person('sender', 'Sender Name'),
      issue: {
        number: 7,
        title: 'Issue title',
        htmlUrl: 'https://git.example.test/owner/repo/issues/7',
        user: person('issue-author', 'Issue Author'),
      },
      comment: {
        body: 'General comment body',
        htmlUrl:
          'https://git.example.test/owner/repo/issues/7#issuecomment-9',
        user: person('comment-author', 'Comment Author'),
      },
      isPull: false,
    };

    expect(templates.renderComment(event)).toEqual({
      thread: {
        title: '[owner/repo] #7 · Issue title',
        body: [
          '작성자: Issue Author',
          '링크: https://git.example.test/owner/repo/issues/7',
        ].join('\n'),
      },
      comment: {
        body: [
          '💬 Sender Name:',
          '',
          'General comment body',
          '',
          'https://git.example.test/owner/repo/issues/7#issuecomment-9',
        ].join('\n'),
      },
    });
  });

  it('falls back to login for every empty full name', () => {
    const event: GiteaCommentEvent = {
      type: 'reviewer-requested',
      repository: { fullName: 'owner/repo' },
      sender: person('sender-login', '   '),
      pullRequest: pullRequest({ user: person('author-login', '') }),
      requestedReviewer: person('reviewer-login', ''),
    };
    const rendered = templates.renderComment(event);

    expect(rendered.thread.body).toContain('작성자: author-login');
    expect(rendered.comment.body).toBe(
      '👀 sender-login님이 reviewer-login님에게 리뷰를 요청했습니다.',
    );
  });

  it('omits the optional pull request body when empty', () => {
    expect(templates.renderThread(opened({ body: '   ' })).body).toBe(
      [
        '작성자: Author Name',
        '브랜치: feature/bridge → main',
        '링크: https://git.example.test/owner/repo/pulls/42',
      ].join('\n'),
    );
  });

  it.each(['review-rejected', 'review-comment'] as const)(
    'omits optional empty content for %s',
    (type) => {
      const body = templates.renderComment(commentEvent(type, '  ')).comment
        .body;

      expect(body).not.toContain('\n');
      expect(body).not.toContain('  ');
    },
  );

  it('keeps 500 mixed Unicode PR body code points without splitting a surrogate pair', () => {
    const excerpt = mixedText(500);
    const atBoundary = templates.renderThread(
      opened({ body: excerpt }),
    );
    const overBoundary = templates.renderThread(
      opened({ body: `${excerpt}💥` }),
    );

    expect(atBoundary.body.endsWith(excerpt)).toBe(true);
    expect(overBoundary.body).toBe(atBoundary.body);
    expect(hasLoneSurrogate(overBoundary.body)).toBe(false);
  });

  it('keeps 1,000 mixed Unicode general-comment code points without splitting a surrogate pair', () => {
    const excerpt = mixedText(1_000);
    const event: GiteaCommentEvent = {
      type: 'general-comment',
      repository: { fullName: 'owner/repo' },
      sender: person('sender'),
      issue: {
        number: 7,
        title: 'Issue',
        htmlUrl: 'https://git.example.test/issues/7',
        user: person('author'),
      },
      comment: {
        body: excerpt,
        htmlUrl: 'https://git.example.test/issues/7#comment-1',
        user: person('commenter'),
      },
      isPull: false,
    };
    const atBoundary = templates.renderComment(event).comment.body;
    event.comment.body = `${excerpt}💥`;
    const overBoundary = templates.renderComment(event).comment.body;

    expect(atBoundary).toContain(excerpt);
    expect(overBoundary).toBe(atBoundary);
    expect(hasLoneSurrogate(overBoundary)).toBe(false);
    expect(
      overBoundary.endsWith(
        'https://git.example.test/issues/7#comment-1',
      ),
    ).toBe(true);
  });

  it('keeps 200 mixed Unicode title code points without splitting a surrogate pair', () => {
    const prefix = '[owner/repo] PR #42 · ';
    const title = mixedText(200 - codePointLength(prefix));
    const atBoundary = templates.renderThread(
      opened({ title }),
    );
    const overBoundary = templates.renderThread(
      opened({ title: `${title}💥` }),
    );

    expect(codePointLength(atBoundary.title)).toBe(200);
    expect(atBoundary.title).toBe(`${prefix}${title}`);
    expect(overBoundary.title).toBe(atBoundary.title);
    expect(hasLoneSurrogate(overBoundary.title)).toBe(false);
  });

  it('keeps 10,000 mixed Unicode final-content code points without splitting a surrogate pair', () => {
    const prefix = '💬 Review Person님의 리뷰 코멘트:\n\n';
    const contentAtBoundary = mixedText(
      10_000 - codePointLength(prefix),
    );
    const atBoundary = templates.renderComment(
      commentEvent('review-comment', contentAtBoundary),
    ).comment.body;
    const overBoundary = templates.renderComment(
      commentEvent('review-comment', `${contentAtBoundary}💥`),
    ).comment.body;

    expect(codePointLength(atBoundary)).toBe(10_000);
    expect(overBoundary).toBe(atBoundary);
    expect(overBoundary.startsWith(prefix)).toBe(true);
    expect(hasLoneSurrogate(overBoundary)).toBe(false);
  });

  it('limits final anchor content to 10,000 characters after composition', () => {
    const event: GiteaCommentEvent = {
      type: 'general-comment',
      repository: { fullName: 'owner/repo' },
      sender: person('sender'),
      issue: {
        number: 7,
        title: 'Issue',
        htmlUrl: `https://git.example.test/${'u'.repeat(11_000)}`,
        user: person('author'),
      },
      comment: {
        body: 'comment',
        htmlUrl: 'https://git.example.test/comment',
        user: person('commenter'),
      },
      isPull: false,
    };

    const body = templates.renderComment(event).thread.body;

    expect(codePointLength(body)).toBe(10_000);
    expect(hasLoneSurrogate(body)).toBe(false);
  });
});
