import { join } from "node:path";
import { readJson, writeJsonAtomic } from "./files.ts";
import type { Issue, IssueRef, TriageResult } from "./types.ts";

/** The per-issue result files. A result is final until its issue is updated on GitHub. */
export class ResultStore {
  private readonly directory: string;

  constructor(runsDir: string) {
    this.directory = join(runsDir, "triage");
  }

  private path(ref: IssueRef): string {
    return join(this.directory, ref.repo, `issue-${ref.number}.json`);
  }

  read(ref: IssueRef): TriageResult | undefined {
    return readJson<TriageResult>(this.path(ref));
  }

  isCurrent(issue: Pick<Issue, "repo" | "number" | "updatedAt">): boolean {
    const saved = this.read(issue);
    return saved !== undefined && saved.issue.updatedAt >= issue.updatedAt;
  }

  /** Safe to call twice: the second call for the same issue version changes nothing. */
  record(result: TriageResult): "saved" | "already saved" {
    if (this.isCurrent(result.issue)) {
      return "already saved";
    }
    writeJsonAtomic(this.path(result.issue), result);
    return "saved";
  }
}
