import assert from "node:assert/strict";
import { test } from "node:test";
import { confirmDuplicates, findSimilarIssues } from "../src/similarity.ts";
import { makeIssue } from "./helpers.ts";

const original = makeIssue({ number: 1, title: "Timer crashes when brew time is zero", body: "Set the time to 0 and press start." });
const unrelated = makeIssue({ number: 2, title: "Add a dark theme", body: "For early mornings." });
const duplicate = makeIssue({ number: 3, title: "Timer crashes if the brew time is zero", body: "It stops when I set the time to 0 and press start." });
const known = [original, unrelated, duplicate];

test("finds the older issue and the reviewer's measure confirms it", () => {
  const similar = findSimilarIssues(duplicate, known);
  assert.deepEqual(similar.map(({ number }) => number), [1]);
  assert.deepEqual(confirmDuplicates(duplicate, similar, known).map(({ number }) => number), [1]);
});

test("the older issue is not called a duplicate of the newer one", () => {
  assert.deepEqual(findSimilarIssues(original, known), []);
});

test("the reviewer drops a candidate that does not hold up", () => {
  const candidate = { number: 2, title: unrelated.title, score: 0.4 };
  assert.deepEqual(confirmDuplicates(duplicate, [candidate], known), []);
});
