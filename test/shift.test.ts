import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import type { TestContext } from "node:test";
import type { Config } from "../src/config.ts";
import { NightLog } from "../src/log.ts";
import { NightShift, takeTurns } from "../src/shift.ts";
import { newShift, nextSlot } from "../src/state.ts";
import type { Issue, IssueSource } from "../src/types.ts";
import { makeIssue, makeTempDir } from "./helpers.ts";

function makeSource(overrides: Partial<IssueSource>): IssueSource {
  const issues = [makeIssue({ title: "Add a dark theme" })];
  return {
    description: "test",
    listIssues: async () => ({ issues, pullRequests: 0, truncated: false }),
    getIssue: async (): Promise<Issue> => issues[0],
    knownIssues: () => issues,
    pausedUntil: () => undefined,
    ...overrides
  };
}

function makeConfig(context: TestContext): Config {
  const runsDir = join(makeTempDir(context), "runs");
  return { repos: ["demo/app"], hours: 0.0005, intervalMinutes: 1, stepDelaySeconds: 0, maxIssuesPerCycle: 10, cacheMinutes: 0, runsDir };
}

async function runShift(config: Config, source: IssueSource): Promise<{ report: string; log: string }> {
  await new NightShift(config, source, new NightLog(config.runsDir)).run();
  const read = (name: string) => readFileSync(join(config.runsDir, name), "utf8");
  return { report: read("morning-report.md"), log: read("night-shift.log") };
}

describe("night shift", { concurrency: true }, () => {
  test("a failing issue does not stop the shift and is reported", async (context) => {
    const source = makeSource({ getIssue: () => Promise.reject(new Error("connection lost")) });
    const { report, log } = await runShift(makeConfig(context), source);
    assert.match(log, /demo\/app#1 failed at fetch \(attempt 1 of 3\), will try again next cycle: .*connection lost/);
    assert.match(report, /demo\/app#1: could not be triaged/);
    assert.match(report, /Issues triaged: 0/);
  });

  test("issues left waiting by the request budget are reported", async (context) => {
    const source = makeSource({ pausedUntil: () => new Date(Date.now() + 60_000) });
    const { report } = await runShift(makeConfig(context), source);
    assert.match(report, /## Left for the next shift\n\n- demo\/app#1\n/);
  });

  test("a repository that cannot be listed is reported", async (context) => {
    const source = makeSource({ listIssues: () => Promise.reject(new Error("GitHub answered 404")) });
    const { report } = await runShift(makeConfig(context), source);
    assert.match(report, /could not list the issues of demo\/app: GitHub answered 404/);
  });

  test("later cycles skip finished issues and triage updated ones again", async (context) => {
    const versions = ["2026-01-01T00:00:00Z", "2026-01-01T00:00:00Z", "2026-01-02T00:00:00Z"];
    let cycle = 0;
    let current = makeIssue({ title: "Add a dark theme" });
    const source = makeSource({
      listIssues: async () => {
        current = { ...current, updatedAt: versions[Math.min(cycle, versions.length - 1)] };
        cycle += 1;
        return { issues: [current], pullRequests: 0, truncated: false };
      },
      getIssue: async () => current
    });
    const { log } = await runShift({ ...makeConfig(context), hours: 0.001, intervalMinutes: 0.015 }, source);
    assert.match(log, /cycle 2 done, 0 of 0 pending/);
    assert.match(log, /cycle 3 done, 1 of 1 pending/);
    assert.equal(log.match(/record done/g)?.length, 2);
  });

  test("a damaged checkpoint is ignored and the issue is triaged from the start", async (context) => {
    const config = makeConfig(context);
    mkdirSync(config.runsDir);
    writeFileSync(join(config.runsDir, "state.json"), JSON.stringify(newShift(config, "test", new Date())));
    writeFileSync(join(config.runsDir, "checkpoint.json"), '{"repo": "demo/app", "number"');
    const { report, log } = await runShift(config, makeSource({}));
    assert.match(log, /restarted, no issue was in progress/);
    assert.match(report, /Issues triaged: 1/);
  });
});

test("repositories take turns", () => {
  const [a1, a2, a3, b1] = [1, 2, 3, 4].map((number) => makeIssue({ number }));
  assert.deepEqual(takeTurns([[a1, a2, a3], [], [b1]]), [a1, b1, a2, a3]);
  assert.deepEqual(takeTurns([]), []);
});

test("slots missed while the process was down are skipped", () => {
  const config = { hours: 7, intervalMinutes: 15 } as Config;
  const state = newShift(config, "test", new Date("2026-01-01T00:00:00Z"));
  assert.equal(nextSlot(state, new Date("2026-01-01T00:00:10Z")), "2026-01-01T00:15:00.000Z");
  assert.equal(nextSlot(state, new Date("2026-01-01T01:02:00Z")), "2026-01-01T01:15:00.000Z");
});
