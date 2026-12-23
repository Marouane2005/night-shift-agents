import type { Classification, Issue, IssueKind, Priority } from "./types.ts";

type Signals = {
  labels: string[];
  title: RegExp;
  body: RegExp;
  /** Headings that only a report of this kind has. */
  headings?: RegExp;
};

// A label outweighs everything else, and a title outweighs the body.
const LABEL_WEIGHT = 12;
const TITLE_WEIGHT = 5;
const HEADING_WEIGHT = 3;
const BODY_WEIGHT = 1;
const CONFIDENT_SCORE = 3;

// Listed in tie-break order: when two kinds score the same, the first one wins.
const SIGNALS: Record<IssueKind, Signals> = {
  bug: {
    labels: ["bug", "defect", "regression", "crash"],
    title: /\b(bug|crash(es|ed)?|broken|fails?|failing|error|exception|regression|wrong|incorrect|not working|doesn'?t work|cannot|can'?t)\b/i,
    body: /\b(steps to reproduce|expected behaviou?r|actual behaviou?r|traceback|stack trace|segfault|regression)\b/i,
    headings: /^(?:#+ *|\*\*)(?:bug|describe the bug|repro|minimal repro|steps to reproduce|error message|actual)/im
  },
  docs: {
    labels: ["documentation", "docs"],
    title: /\b(docs?|documentation|readme|typo|changelog|tutorial|guide|notes?)\b/i,
    body: /\b(documentation|readme|typo)\b/i
  },
  question: {
    labels: ["question", "support", "help"],
    title: /(?:\?\s*$)|(?:^(?:how|why|what|when|where|is|are|does|can i|should i)\b)/i,
    body: /\b(how (do|can|should) i|is it possible|is there a way|wondering)\b/i
  },
  feature: {
    labels: ["enhancement", "feature", "feature request"],
    title: /(?:^(?:add|allow|support|have|let|make|show|read|enable|implement|give|introduce)\b)|(?:\b(?:feature|support for)\b)/i,
    body: /\b(feature request|would be (nice|great|useful)|done when|acceptance criteria|proposal)\b/i
  }
};

// What a bug title says about the software, as in "the parser drops the last line".
const SYMPTOM_TITLE = /\b(drops|dropped|ignores|ignored|loses|hangs|throws|leaks|corrupts|crashes|never|twice|stale|silently)\b/i;

const KIND_LABEL: Record<IssueKind, string> = {
  bug: "bug",
  docs: "documentation",
  question: "question",
  feature: "enhancement"
};

const URGENT_LABELS = new Set(["critical", "urgent", "security", "p0", "p1", "priority: high"]);
const URGENT_TEXT = /\b(vulnerabilit(y|ies)|data loss|corrupts?|crash(es|ed)?|outage|cannot start|won'?t start|leaks? (secrets?|credentials|tokens?))\b/i;
const REPRODUCTION_TEXT = /\b(steps to reproduce|to reproduce|reproduction|repro)\b/i;
const EXPECTATION_TEXT = /\b(expected|should have|instead of)\b/i;
const VERSION_TEXT = /\b(version|v?\d+\.\d+(\.\d+)?|windows|macos|linux|ubuntu)\b/i;

function lowerLabels(issue: Issue): string[] {
  return issue.labels.map((label) => label.toLowerCase());
}

function withoutCode(text: string): string {
  return text.replaceAll(/```[\s\S]*?```/g, " ").replaceAll(/`[^`\n]*`/g, " ");
}

/** Labels the author already proposed on a "Suggested labels:" line of the body. */
function labelsProposedInBody(body: string): string[] {
  const line = body.split("\n").find((text) => /suggested labels/i.test(text)) ?? "";
  return [...line.matchAll(/`([^`]+)`/g)].map((match) => match[1].toLowerCase());
}

function scoreKind(kind: IssueKind, title: string, body: string, labels: string[]): number {
  const signals = SIGNALS[kind];
  const label = signals.labels.some((name) => labels.includes(name)) ? LABEL_WEIGHT : 0;
  const titleMatches = signals.title.test(title) || (kind === "bug" && SYMPTOM_TITLE.test(title));
  const titleScore = titleMatches ? TITLE_WEIGHT : 0;
  const headingScore = signals.headings?.test(body) ? HEADING_WEIGHT : 0;
  const bodyScore = signals.body.test(body) ? BODY_WEIGHT : 0;
  return label + titleScore + headingScore + bodyScore;
}

/** The kind the existing labels already state, if they state one. */
export function kindFromLabels(issue: Issue): IssueKind | undefined {
  const labels = lowerLabels(issue);
  const kinds = Object.keys(SIGNALS) as IssueKind[];
  return kinds.find((kind) => SIGNALS[kind].labels.some((name) => labels.includes(name)));
}

function choosePriority(kind: IssueKind, issue: Issue, labels: string[]): Priority {
  const urgentText = kind === "bug" && URGENT_TEXT.test(`${issue.title}\n${withoutCode(issue.body)}`);
  if (urgentText || labels.some((label) => URGENT_LABELS.has(label))) {
    return "high";
  }
  const minor = kind === "docs" || kind === "question" || labels.includes("good first issue");
  return minor ? "low" : "medium";
}

function findMissingInfo(kind: IssueKind, body: string): string[] {
  if (kind !== "bug") {
    return [];
  }
  const checks: [string, boolean][] = [
    ["steps to reproduce", REPRODUCTION_TEXT.test(body) || body.includes("```")],
    ["expected behaviour", EXPECTATION_TEXT.test(body)],
    ["version or platform", VERSION_TEXT.test(body)]
  ];
  return checks.filter(([, present]) => !present).map(([name]) => name);
}

export function classifyIssue(issue: Issue): Classification {
  const existing = lowerLabels(issue);
  const proposed = labelsProposedInBody(issue.body);
  const labels = [...existing, ...proposed];
  const text = withoutCode(issue.body);

  let kind: IssueKind = "feature";
  let best = 0;
  for (const candidate of Object.keys(SIGNALS) as IssueKind[]) {
    const score = scoreKind(candidate, issue.title, text, labels);
    if (score > best) {
      best = score;
      kind = candidate;
    }
  }

  const missingInfo = findMissingInfo(kind, issue.body);
  const wanted = new Set([KIND_LABEL[kind], ...proposed]);
  if (missingInfo.includes("steps to reproduce")) {
    wanted.add("needs-info");
  }
  return {
    kind,
    confidence: best >= CONFIDENT_SCORE ? "high" : "low",
    priority: choosePriority(kind, issue, labels),
    suggestedLabels: [...wanted].filter((label) => !existing.includes(label)),
    missingInfo
  };
}
