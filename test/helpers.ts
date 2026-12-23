import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";
import type { Issue } from "../src/types.ts";

export function makeIssue(fields: Partial<Issue>): Issue {
  return {
    repo: "demo/app",
    number: 1,
    title: "Title",
    body: "Body",
    state: "open",
    labels: [],
    author: "someone",
    updatedAt: "2026-01-01T00:00:00Z",
    url: "https://example.com/1",
    ...fields
  };
}

export function makeTempDir(context: TestContext): string {
  const directory = mkdtempSync(join(tmpdir(), "night-shift-"));
  context.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

export function readLines(file: string): string[] {
  return readFileSync(file, "utf8").trimEnd().split("\n");
}
