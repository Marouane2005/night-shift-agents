import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, test } from "node:test";
import type { TestContext } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { WORK_STEPS } from "../src/workflow.ts";
import { makeIssue, makeTempDir, readLines } from "./helpers.ts";

type LogRecord = { message: string; issue?: string; step?: string };

const PROGRAM = resolve("src/night.ts");
const KILL_TIMEOUT_MS = 20_000;

/** Every test starts the program in its own project folder. */
function prepare(context: TestContext, settings: object): { runsDir: string; start: () => ChildProcess } {
  const directory = makeTempDir(context);
  const runsDir = join(directory, "runs");
  const fixture = "fixtures/demo-issues.json";
  const issues = [1, 2].map((number) => makeIssue({ number, title: `Add option ${number}`, body: "x ".repeat(3000) }));
  mkdirSync(join(directory, "fixtures"));
  writeFileSync(join(directory, fixture), JSON.stringify(issues));
  writeFileSync(join(directory, "nightshift.config.json"), JSON.stringify({ repos: ["demo/app"], fixture, ...settings }));
  const start = () => {
    const child = spawn(process.execPath, [PROGRAM], { cwd: directory, stdio: "ignore" });
    context.after(() => child.kill("SIGKILL"));
    return child;
  };
  return { runsDir, start };
}

async function killAfterStep(child: ChildProcess, logFile: string, issue: string, step: string): Promise<void> {
  const deadline = Date.now() + KILL_TIMEOUT_MS;
  while (!existsSync(logFile) || !readFileSync(logFile, "utf8").includes(`${issue}: ${step} done`)) {
    assert.ok(Date.now() < deadline, `${issue} never reached ${step}`);
    await sleep(20);
  }
  child.kill("SIGKILL");
  const [, signal] = await once(child, "exit");
  assert.equal(signal, "SIGKILL");
}

// Each test has its own folder and processes, so they can run at the same time.
describe("restart after SIGKILL", { concurrency: true }, () => {
  for (const [index, step] of ["fetch", "triage", "review"].entries()) {
    test(`a process killed after ${step} resumes at the next step and repeats nothing`, async (context) => {
      const { runsDir, start } = prepare(context, { hours: 0.002, intervalMinutes: 1, stepDelaySeconds: 0.2 });
      await killAfterStep(start(), join(runsDir, "night-shift.log"), "demo/app#1", step);
      const checkpoint = JSON.parse(readFileSync(join(runsDir, "checkpoint.json"), "utf8"));
      assert.deepEqual(checkpoint.checkpoint.nextNodeIds, [WORK_STEPS[index + 1]]);

      const [code] = await once(start(), "exit");
      assert.equal(code, 0);

      const records = readLines(join(runsDir, "night-shift.jsonl")).map((line) => JSON.parse(line) as LogRecord);
      const restart = records.find(({ message }) => message.startsWith("restarted"));
      assert.match(restart?.message ?? "", new RegExp(`resuming from ${WORK_STEPS[index + 1]} of issue demo/app#1`));
      for (const issue of ["demo/app#1", "demo/app#2"]) {
        const steps = records.filter((record) => record.issue === issue).map((record) => record.step);
        assert.deepEqual(steps, WORK_STEPS);
      }
      const report = readFileSync(join(runsDir, "morning-report.md"), "utf8");
      assert.match(report, /Issues triaged: 2/);
      assert.match(report, /Restarts: 1/);
      assert.ok(!existsSync(join(runsDir, "checkpoint.json")));
    });
  }

  test("a restart between cycles keeps the schedule and the finished issues", async (context) => {
    const { runsDir, start } = prepare(context, { hours: 0.002, intervalMinutes: 1 });
    const child = start();
    const logFile = join(runsDir, "night-shift.log");
    while (!existsSync(logFile) || !readFileSync(logFile, "utf8").includes("heartbeat")) {
      await sleep(20);
    }
    child.kill("SIGKILL");
    await once(child, "exit");
    const before = JSON.parse(readFileSync(join(runsDir, "state.json"), "utf8"));

    const [code] = await once(start(), "exit");
    assert.equal(code, 0);
    const after = JSON.parse(readFileSync(join(runsDir, "state.json"), "utf8"));
    assert.equal(after.startedAt, before.startedAt);
    assert.equal(after.endsAt, before.endsAt);
    assert.equal(after.cyclesDone, 1);
    assert.deepEqual(after.processed, before.processed);
  });
});
