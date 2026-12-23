export type IssueKind = "bug" | "feature" | "docs" | "question";
export type Priority = "high" | "medium" | "low";

export type IssueRef = {
  repo: string;
  number: number;
};

export type Issue = IssueRef & {
  title: string;
  body: string;
  state: string;
  labels: string[];
  author: string;
  updatedAt: string;
  url: string;
};

export type IssueList = {
  issues: Issue[];
  pullRequests: number;
  truncated: boolean;
};

export type SimilarIssue = {
  number: number;
  title: string;
  score: number;
};

export type Classification = {
  kind: IssueKind;
  confidence: "high" | "low";
  priority: Priority;
  suggestedLabels: string[];
  missingInfo: string[];
};

export type Triage = Classification & {
  possibleDuplicates: SimilarIssue[];
};

export type Review = {
  status: "ready" | "needs-human";
  reasons: string[];
  confirmedDuplicates: SimilarIssue[];
};

export type TriageResult = {
  issue: Omit<Issue, "body">;
  triage: Triage;
  review: Review;
  recordedAt: string;
};

/** Where issues come from: the GitHub API at night, a local file in the demo. */
export interface IssueSource {
  readonly description: string;
  listIssues(repo: string): Promise<IssueList>;
  getIssue(ref: IssueRef): Promise<Issue>;
  /** The issues of the last listing, without a request. */
  knownIssues(repo: string): Issue[];
  /** Set while the request budget is used up. */
  pausedUntil(): Date | undefined;
}

export function issueKey(ref: IssueRef): string {
  return `${ref.repo}#${ref.number}`;
}
