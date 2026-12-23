import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { NightLog, formatLine } from "../src/log.ts";
import { makeTempDir, readLines } from "./helpers.ts";

const LINE = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} UTC {2}(system|triager|reviewer) {2}\S.*$/;

test("formats time, actor and message", () => {
  const line = formatLine(new Date("2026-03-04T05:06:07.890Z"), "triager", "issue #1 done");
  assert.equal(line, "2026-03-04 05:06:07 UTC  triager  issue #1 done");
});

test("a message from an issue title cannot add a line or control characters", () => {
  const line = formatLine(new Date(0), "system", "one\ntwo\u001b[31m");
  assert.equal(line, "1970-01-01 00:00:00 UTC  system  one two [31m");
});

test("a new log on the same folder appends to both files", (context) => {
  const directory = makeTempDir(context);
  new NightLog(directory).write("system", "first");
  new NightLog(directory).write("reviewer", "second", { issue: "demo/app#1" });

  const lines = readLines(join(directory, "night-shift.log"));
  assert.equal(lines.length, 2);
  assert.ok(lines.every((line) => LINE.test(line)));
  const records = readLines(join(directory, "night-shift.jsonl")).map((line) => JSON.parse(line));
  assert.deepEqual(records.map(({ actor, message }) => [actor, message]), [["system", "first"], ["reviewer", "second"]]);
  assert.equal(records[1].issue, "demo/app#1");
});
