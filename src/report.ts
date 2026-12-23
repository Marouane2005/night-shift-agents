import { formatTime } from "./log.ts";
import type { ResultStore } from "./results.ts";
import type { ShiftState } from "./state.ts";
import { issueKey } from "./types.ts";
import type { TriageResult } from "./types.ts";

function time(iso: string): string {
  return formatTime(new Date(iso));
}

function minutesBetween(from: string, to: string): string {
  return ((Date.parse(to) - Date.parse(from)) / 60_000).toFixed(1);
}

/** Issue titles come from strangers, so they must not add markup to the report. */
function escapeMarkdown(text: string): string {
  return text.replaceAll(/[\\`*_[\]<>|]/g, String.raw`\$&`).replaceAll(/\s+/g, " ");
}

function issueLink({ issue }: TriageResult): string {
  return `[${issueKey(issue)}](${issue.url}) ${escapeMarkdown(issue.title)}`;
}

function section(title: string, lines: string[], empty: string): string[] {
  return [`## ${title}`, "", ...(lines.length > 0 ? lines : [empty]), ""];
}

function doneTable(results: TriageResult[]): string[] {
  if (results.length === 0) {
    return [];
  }
  const rows = results.map((result) => {
    const { triage, review } = result;
    const labels = triage.suggestedLabels.map(escapeMarkdown).join(", ") || "none";
    return `| ${issueLink(result)} | ${triage.kind} | ${triage.priority} | ${labels} | ${review.status} |`;
  });
  return ["| Issue | Kind | Priority | Labels to add | Review |", "| --- | --- | --- | --- | --- |", ...rows];
}

function humanItems(state: ShiftState, results: TriageResult[]): string[] {
  const flagged = results
    .filter(({ review }) => review.status === "needs-human")
    .map((result) => `- ${issueLink(result)}: ${escapeMarkdown(result.review.reasons.join("; "))}`);
  const failed = Object.values(state.failures).map((failure) => `- ${issueKey(failure)}: could not be triaged, see the errors below`);
  return [...flagged, ...failed];
}

function errorItems(state: ShiftState): string[] {
  const failures = Object.values(state.failures).map(
    (failure) => `- ${issueKey(failure)}: failed at the ${failure.step} step, ${failure.attempts} attempt(s): ${escapeMarkdown(failure.error)}`
  );
  return [...failures, ...state.errors.map(({ at, message }) => `- ${time(at)}: ${escapeMarkdown(message)}`)];
}

function restartItems(state: ShiftState): string[] {
  return state.restarts.map(
    ({ at, lastActiveAt, resumed }) =>
      `- ${time(at)}: ${resumed}. Last saved activity before it: ${time(lastActiveAt)}, so the process was down for at most ${minutesBetween(lastActiveAt, at)} minutes.`
  );
}

export function buildReport(state: ShiftState, store: ResultStore, finishedAt: string): string {
  const results = state.processed.map((ref) => store.read(ref)).filter((result) => result !== undefined);
  const pullRequests = Object.entries(state.skippedPullRequests).map(([repo, count]) => `${repo} ${count}`);
  return [
    "# Morning report",
    "",
    `- Shift: ${time(state.startedAt)} to ${time(finishedAt)} (${minutesBetween(state.startedAt, finishedAt)} minutes)`,
    `- Source: ${state.source}`,
    `- Cycles completed: ${state.cyclesDone}, one every ${state.intervalMinutes} minutes`,
    `- Issues triaged: ${results.length}`,
    `- Open issues not reached: ${state.waiting.length}`,
    `- Restarts: ${state.restarts.length}`,
    `- Open pull requests skipped: ${pullRequests.join(", ") || "none"}`,
    "",
    ...section("Needs a human", humanItems(state, results), "Nothing was flagged."),
    ...section("What was done", doneTable(results), "No new or updated issues were found."),
    ...section("Left for the next shift", state.waiting.map((key) => `- ${key}`), "Every open issue was reached."),
    ...section("Errors", errorItems(state), "No errors."),
    ...section("Restarts", restartItems(state), "The process was not restarted."),
    "Kinds, priorities and duplicates are suggestions made by fixed rules. Nothing was posted to GitHub.",
    ""
  ].join("\n");
}
