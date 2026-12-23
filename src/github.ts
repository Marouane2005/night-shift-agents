import { join } from "node:path";
import { readJson, writeJsonAtomic } from "./files.ts";
import type { Issue, IssueList, IssueRef, IssueSource } from "./types.ts";

const API = "https://api.github.com";
const PAGE_SIZE = 100;
const MAX_PAGES = 5;
const MAX_BODY_LENGTH = 8000;
const REQUEST_TIMEOUT_MS = 20_000;
/** Requests left untouched, because the hourly budget is shared by everyone on this IP address. */
const RESERVED_REQUESTS = 5;
const HOUR_MS = 3_600_000;

export type GitHubIssue = {
  number: number;
  title: string;
  body: string | null;
  state: string;
  labels: ({ name?: string } | string)[];
  user: { login: string } | null;
  updated_at: string;
  html_url: string;
  pull_request?: object;
};

type CachedResponse = { fetchedAt: number; etag: string | null; data: unknown };
type Budget = { remaining: number; resetAt: number };

export function toIssue(repo: string, raw: GitHubIssue): Issue {
  return {
    repo,
    number: raw.number,
    title: raw.title,
    body: (raw.body ?? "").slice(0, MAX_BODY_LENGTH),
    state: raw.state,
    labels: raw.labels.map((label) => (typeof label === "string" ? label : (label.name ?? ""))),
    author: raw.user?.login ?? "unknown",
    updatedAt: raw.updated_at,
    url: raw.html_url
  };
}

export type GitHubSourceOptions = {
  cacheDir: string;
  cacheMinutes: number;
  fetch?: typeof fetch;
};

/** Reads public issues without a login. It only ever sends GET requests. */
export class GitHubSource implements IssueSource {
  readonly description = "GitHub REST API, read-only";
  private readonly cacheDir: string;
  private readonly cacheMs: number;
  private readonly fetch: typeof fetch;

  constructor(options: GitHubSourceOptions) {
    this.cacheDir = options.cacheDir;
    this.cacheMs = options.cacheMinutes * 60_000;
    this.fetch = options.fetch ?? fetch;
  }

  /** Lists open items only: closed ones would push old open issues past the page limit. */
  async listIssues(repo: string): Promise<IssueList> {
    const items: GitHubIssue[] = [];
    let truncated = true;
    for (let page = 1; page <= MAX_PAGES && truncated; page += 1) {
      const batch = await this.get<GitHubIssue[]>(`/repos/${repo}/issues?state=open&per_page=${PAGE_SIZE}&page=${page}`);
      items.push(...batch);
      truncated = batch.length === PAGE_SIZE;
    }
    const issues = items.filter((item) => !item.pull_request).map((item) => toIssue(repo, item));
    const pullRequests = items.length - issues.length;
    writeJsonAtomic(this.listFile(repo), issues);
    return { issues, pullRequests, truncated };
  }

  async getIssue({ repo, number }: IssueRef): Promise<Issue> {
    return toIssue(repo, await this.get<GitHubIssue>(`/repos/${repo}/issues/${number}`));
  }

  knownIssues(repo: string): Issue[] {
    return readJson<Issue[]>(this.listFile(repo)) ?? [];
  }

  pausedUntil(): Date | undefined {
    const budget = readJson<Budget>(this.budgetFile());
    const exhausted = budget && budget.remaining <= RESERVED_REQUESTS && budget.resetAt > Date.now();
    return exhausted ? new Date(budget.resetAt) : undefined;
  }

  private listFile(repo: string): string {
    return join(this.cacheDir, `issues-${repo.replace("/", "__")}.json`);
  }

  private budgetFile(): string {
    return join(this.cacheDir, "rate-limit.json");
  }

  private async get<T>(path: string): Promise<T> {
    const file = join(this.cacheDir, "responses", `${path.replaceAll(/[^\w.-]+/g, "_")}.json`);
    const cached = readJson<CachedResponse>(file);
    if (cached && Date.now() - cached.fetchedAt < this.cacheMs) {
      return cached.data as T;
    }
    const paused = this.pausedUntil();
    if (paused) {
      throw new Error(`GitHub request budget used up until ${paused.toISOString()}`);
    }
    const response = await this.request(path, cached?.etag);
    this.saveBudget(response);
    if (response.status === 304 && cached) {
      writeJsonAtomic(file, { ...cached, fetchedAt: Date.now() });
      return cached.data as T;
    }
    if (!response.ok) {
      throw new Error(`GitHub answered ${response.status} for ${path}`);
    }
    const data = (await response.json()) as T;
    writeJsonAtomic(file, { fetchedAt: Date.now(), etag: response.headers.get("etag"), data });
    return data;
  }

  private request(path: string, etag?: string | null): Promise<Response> {
    const headers: Record<string, string> = {
      accept: "application/vnd.github+json",
      "user-agent": "issue-triage-client",
      "x-github-api-version": "2022-11-28"
    };
    if (etag) {
      headers["if-none-match"] = etag;
    }
    return this.fetch(`${API}${path}`, { headers, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  }

  private saveBudget(response: Response): void {
    const { headers, status } = response;
    const retryAfter = Number(headers.get("retry-after"));
    if (retryAfter > 0) {
      this.writeBudget({ remaining: 0, resetAt: Date.now() + retryAfter * 1000 });
      return;
    }
    const remaining = headers.get("x-ratelimit-remaining");
    if (remaining !== null) {
      this.writeBudget({ remaining: Number(remaining), resetAt: Number(headers.get("x-ratelimit-reset")) * 1000 });
    } else if (status === 429) {
      this.writeBudget({ remaining: 0, resetAt: Date.now() + HOUR_MS });
    }
  }

  private writeBudget(budget: Budget): void {
    writeJsonAtomic(this.budgetFile(), budget);
  }
}
