import type { Issue, SimilarIssue } from "./types.ts";

const POSSIBLE_DUPLICATE = 0.35;
const CONFIRMED_DUPLICATE = 0.55;
const MAX_CANDIDATES = 3;
const TITLE_SHARE = 0.6;
const COMPARED_BODY_LENGTH = 600;

const STOP_WORDS = new Set(
  "a an and are as at be but by can do does for from has have if in into is it its of on or so that the their them then there this to was when where which will with context done suggested labels good first issue".split(" ")
);

function words(text: string): Set<string> {
  const found = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return new Set(found.filter((word) => word.length > 1 && !STOP_WORDS.has(word)));
}

function trigrams(text: string): Set<string> {
  const normal = [...words(text)].join(" ");
  const grams = new Set<string>();
  for (let index = 0; index + 3 <= normal.length; index += 1) {
    grams.add(normal.slice(index, index + 3));
  }
  return grams;
}

function countShared(left: Set<string>, right: Set<string>): number {
  return [...left].filter((item) => right.has(item)).length;
}

/** Shared items over all items, from 0 to 1. */
function jaccard(left: Set<string>, right: Set<string>): number {
  const shared = countShared(left, right);
  const total = left.size + right.size - shared;
  return total === 0 ? 0 : shared / total;
}

/** Twice the shared items over the sum of both sizes, from 0 to 1. */
function dice(left: Set<string>, right: Set<string>): number {
  const total = left.size + right.size;
  return total === 0 ? 0 : (2 * countShared(left, right)) / total;
}

function wordScore(left: Issue, right: Issue): number {
  const title = jaccard(words(left.title), words(right.title));
  const body = jaccard(words(left.body), words(right.body));
  return TITLE_SHARE * title + (1 - TITLE_SHARE) * body;
}

function openingText(issue: Issue): string {
  return `${issue.title} ${issue.body.slice(0, COMPARED_BODY_LENGTH)}`;
}

function rank(others: Issue[], score: (other: Issue) => number, threshold: number): SimilarIssue[] {
  return others
    .map((other) => ({ number: other.number, title: other.title, score: Number(score(other).toFixed(2)) }))
    .filter((candidate) => candidate.score >= threshold)
    .sort((left, right) => right.score - left.score)
    .slice(0, MAX_CANDIDATES);
}

/** First pass, by shared words. Only older issues count, so the later report is the duplicate. */
export function findSimilarIssues(issue: Issue, known: Issue[]): SimilarIssue[] {
  const older = known.filter((other) => other.number < issue.number);
  return rank(older, (other) => wordScore(issue, other), POSSIBLE_DUPLICATE);
}

/** Second opinion on the first pass, by a different measure: shared letter groups. */
export function confirmDuplicates(issue: Issue, candidates: SimilarIssue[], known: Issue[]): SimilarIssue[] {
  const numbers = new Set(candidates.map((candidate) => candidate.number));
  const issueGrams = trigrams(openingText(issue));
  return rank(
    known.filter((other) => numbers.has(other.number)),
    (other) => dice(issueGrams, trigrams(openingText(other))),
    CONFIRMED_DUPLICATE
  );
}
