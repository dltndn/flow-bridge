export interface GiteaPerson {
  login?: string;
  full_name?: string;
}

export interface GiteaRepository {
  full_name?: string;
}

export interface GiteaPullRequest {
  number?: number;
  title?: string;
  body?: string;
  html_url?: string;
  user?: GiteaPerson;
  merged?: boolean;
  head?: {
    ref?: string;
  };
  base?: {
    ref?: string;
  };
}

export interface GiteaReview {
  type?: string;
  content?: string;
}

export interface GiteaIssue {
  number?: number;
  title?: string;
  html_url?: string;
  user?: GiteaPerson;
}

export interface GiteaComment {
  body?: string;
  html_url?: string;
  user?: GiteaPerson;
}

export interface GiteaPayload {
  action?: string;
  repository?: GiteaRepository;
  sender?: GiteaPerson;
  pull_request?: GiteaPullRequest;
  review?: GiteaReview;
  requested_reviewer?: GiteaPerson;
  issue?: GiteaIssue;
  comment?: GiteaComment;
  is_pull?: boolean;
}

export interface GiteaPersonData {
  login: string;
  fullName: string;
}

export interface GiteaRepositoryData {
  fullName: string;
}

export interface GiteaPullRequestData {
  number: number;
  title: string;
  body: string;
  htmlUrl: string;
  user: GiteaPersonData;
  merged: boolean;
  headRef: string;
  baseRef: string;
}

export interface GiteaReviewData {
  type:
    | 'pull_request_review_approved'
    | 'pull_request_review_rejected'
    | 'pull_request_review_comment';
  content: string;
}

export interface GiteaIssueData {
  number: number;
  title: string;
  htmlUrl: string;
  user: GiteaPersonData;
}

export interface GiteaCommentData {
  body: string;
  htmlUrl: string;
  user: GiteaPersonData;
}

interface GiteaRecognizedBase {
  repository: GiteaRepositoryData;
  sender: GiteaPersonData;
}

export interface GiteaOpenedEvent extends GiteaRecognizedBase {
  type: 'opened';
  pullRequest: GiteaPullRequestData;
}

interface GiteaPullRequestCommentEvent extends GiteaRecognizedBase {
  pullRequest: GiteaPullRequestData;
}

export type GiteaCommentEvent =
  | (GiteaPullRequestCommentEvent & { type: 'reopened' })
  | (GiteaPullRequestCommentEvent & { type: 'merged' })
  | (GiteaPullRequestCommentEvent & { type: 'closed' })
  | (GiteaPullRequestCommentEvent & {
      type: 'reviewer-requested';
      requestedReviewer: GiteaPersonData;
    })
  | (GiteaPullRequestCommentEvent & {
      type: 'review-approved' | 'review-rejected' | 'review-comment';
      review: GiteaReviewData;
    })
  | (GiteaRecognizedBase & {
      type: 'general-comment';
      issue: GiteaIssueData;
      comment: GiteaCommentData;
      isPull: boolean;
      pullRequest?: GiteaPullRequestData;
    });

export type GiteaRecognizedEvent = GiteaOpenedEvent | GiteaCommentEvent;
