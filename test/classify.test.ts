import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyIssue } from "../src/classify.ts";
import { decideReview, findConcerns } from "../src/review.ts";
import { makeIssue } from "./helpers.ts";

test("a crash report without steps is an urgent bug that needs more information", () => {
  const result = classifyIssue(makeIssue({ title: "App crashes on start", body: "It just closes." }));
  assert.equal(result.kind, "bug");
  assert.equal(result.priority, "high");
  assert.deepEqual(result.missingInfo, ["steps to reproduce", "expected behaviour", "version or platform"]);
  assert.deepEqual(result.suggestedLabels, ["bug", "needs-info"]);
});

test("a complete bug report is not missing anything", () => {
  const body = "Steps to reproduce: click save.\nExpected: it saves.\nVersion 1.2.0";
  const result = classifyIssue(makeIssue({ title: "Save button is broken", body }));
  assert.equal(result.kind, "bug");
  assert.deepEqual(result.missingInfo, []);
});

test("recognises features, docs and questions", () => {
  const kindOf = (title: string) => classifyIssue(makeIssue({ title })).kind;
  assert.equal(kindOf("Add a dark theme"), "feature");
  assert.equal(kindOf("Typo in the install guide"), "docs");
  assert.equal(kindOf("How do I change the port?"), "question");
});

test("a title that describes a symptom is a bug", () => {
  for (const title of ["The parser drops the last line", "`limit` config ignored", "list() returns a stale page"]) {
    const result = classifyIssue(makeIssue({ title }));
    assert.deepEqual([result.kind, result.confidence], ["bug", "high"], title);
  }
});

test("bug report headings decide when the title says nothing", () => {
  const body = "## Minimal reproduction\n\nCancel the run.";
  const result = classifyIssue(makeIssue({ title: "Tasks continue after the run is cancelled", body }));
  assert.deepEqual([result.kind, result.confidence], ["bug", "high"]);
});

test("a feature title or label outweighs bug report headings", () => {
  const body = "### Reproduction\n\nNone.\n\n### Error Message and Stack Trace\n\nNone.";
  assert.equal(classifyIssue(makeIssue({ title: "Add a dark theme", body })).kind, "feature");
  assert.equal(classifyIssue(makeIssue({ title: "Output is never streamed", body, labels: ["enhancement"] })).kind, "feature");
});

test("an existing label outweighs the title and is not suggested again", () => {
  const result = classifyIssue(makeIssue({ title: "Add a missing check", labels: ["bug"] }));
  assert.equal(result.kind, "bug");
  assert.ok(!result.suggestedLabels.includes("bug"));
});

test("keeps labels the author proposed in the body", () => {
  const body = "**Suggested labels:** `good first issue`, `cli`";
  const result = classifyIssue(makeIssue({ title: "Add a flag", body, labels: ["good first issue"] }));
  assert.deepEqual(result.suggestedLabels, ["enhancement", "cli"]);
  assert.equal(result.priority, "low");
});

test("the reviewer flags a guess and passes a clear triage", () => {
  const vague = makeIssue({ title: "Colours", body: "" });
  const vagueConcerns = findConcerns(vague, { ...classifyIssue(vague), possibleDuplicates: [] });
  assert.equal(decideReview(vagueConcerns, []).status, "needs-human");
  assert.equal(vagueConcerns.length, 2);

  const clear = makeIssue({ title: "Add a dark theme" });
  const clearConcerns = findConcerns(clear, { ...classifyIssue(clear), possibleDuplicates: [] });
  assert.equal(decideReview(clearConcerns, []).status, "ready");
});
