import { kindFromLabels } from "./classify.ts";
import type { Issue, Review, SimilarIssue, Triage } from "./types.ts";

/** Everything about a triage that a person should look at. An empty list means it can stand. */
export function findConcerns(issue: Issue, triage: Triage): string[] {
  const labelled = kindFromLabels(issue);
  const checks: [boolean, string][] = [
    [issue.body.trim() === "", "the issue has no description"],
    [triage.confidence === "low", `the kind "${triage.kind}" is a guess, few signals matched`],
    [labelled !== undefined && labelled !== triage.kind, `existing labels say ${labelled}, the triager says ${triage.kind}`],
    [triage.priority === "high", "high priority"],
    [triage.missingInfo.length > 0, `ask the author for: ${triage.missingInfo.join(", ")}`],
    [triage.kind === "question", "the author is waiting for an answer"]
  ];
  return checks.filter(([applies]) => applies).map(([, reason]) => reason);
}

export function decideReview(concerns: string[], confirmedDuplicates: SimilarIssue[]): Review {
  const duplicateReasons = confirmedDuplicates.map(({ number }) => `likely duplicate of #${number}, decide whether to close it`);
  const reasons = [...concerns, ...duplicateReasons];
  return { status: reasons.length > 0 ? "needs-human" : "ready", reasons, confirmedDuplicates };
}
