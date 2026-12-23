import { StartupError } from "./errors.ts";
import { readJson } from "./files.ts";
import { displayPath } from "./paths.ts";
import type { Issue, IssueList, IssueRef, IssueSource } from "./types.ts";

/** Reads made-up issues from a local file, for the demo and the tests. */
export class FixtureSource implements IssueSource {
  readonly description: string;
  private readonly issues: Issue[];

  constructor(file: string) {
    const issues = readJson<Issue[]>(file);
    if (!issues) {
      throw new StartupError("the fixture file of the config was not found");
    }
    this.description = `local fixture ${displayPath(file)} (not real GitHub data)`;
    this.issues = issues;
  }

  async listIssues(repo: string): Promise<IssueList> {
    return { issues: this.knownIssues(repo), pullRequests: 0, truncated: false };
  }

  async getIssue({ repo, number }: IssueRef): Promise<Issue> {
    const issue = this.knownIssues(repo).find((candidate) => candidate.number === number);
    if (!issue) {
      throw new Error(`Issue ${repo}#${number} is not in the fixture`);
    }
    return issue;
  }

  knownIssues(repo: string): Issue[] {
    return this.issues.filter((issue) => issue.repo === repo);
  }

  pausedUntil(): undefined {
    return undefined;
  }
}
