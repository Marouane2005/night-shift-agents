import assert from "node:assert/strict";
import { resolve } from "node:path";
import { test } from "node:test";
import { loadConfig } from "../src/config.ts";
import { StartupError, describeFatalError } from "../src/errors.ts";
import { pickConfigFile, pickFixtureFile, pickRunsFolder } from "../src/paths.ts";

function failure(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    assert.ok(error instanceof StartupError);
    return describeFatalError(error);
  }
  return assert.fail("expected an error");
}

test("the default config writes to runs/ and flags win over the environment", () => {
  assert.equal(loadConfig([], {}).runsDir, "runs");
  const env = { NIGHTSHIFT_RUNS_DIR: "runs-demo", NIGHTSHIFT_HOURS: "3" };
  assert.equal(loadConfig([], env).runsDir, "runs-demo");
  const config = loadConfig(["--runs-dir", "runs-demo/short"], env);
  assert.deepEqual([config.runsDir, config.hours], ["runs-demo/short", 3]);
});

test("the demo config names known paths", () => {
  const config = loadConfig(["--config", "fixtures/demo.config.json"], {});
  assert.deepEqual([config.runsDir, config.fixture], ["runs-demo", "fixtures/demo-issues.json"]);
});

test("another spelling of a known path gives the known path", () => {
  for (const path of ["runs", "./runs/", "runs-demo/../runs", resolve("runs")]) {
    assert.equal(pickRunsFolder(path), "runs");
  }
});

test("every other path is rejected", () => {
  for (const path of ["/etc", "../runs", "runs/..", "runs-demo/other", "runs\0", "", ".", undefined, 1]) {
    assert.throws(() => pickRunsFolder(path), StartupError);
    assert.throws(() => pickConfigFile(path), StartupError);
    assert.throws(() => pickFixtureFile(path), StartupError);
  }
});

test("startup errors are clear and do not repeat what was passed in", () => {
  const messages = [
    failure(() => loadConfig([], { NIGHTSHIFT_HOURS: "s3cret" })),
    failure(() => loadConfig(["--s3cret"], {})),
    failure(() => loadConfig(["--config", "s3cret.json"], {}))
  ];
  assert.match(messages[0], /hours must be a positive number/);
  assert.match(messages[1], /--interval-minutes/);
  assert.match(messages[2], /--config must be one of: nightshift/);
  assert.ok(messages.every((message) => !message.includes("s3cret")));
});

test("an unexpected error is reduced to its type and code", () => {
  const error = Object.assign(new Error("open '/home/me/s3cret'"), { code: "EACCES", syscall: "open" });
  assert.equal(describeFatalError(error), "unexpected Error (EACCES during open)");
  assert.equal(describeFatalError("s3cret"), "unexpected error");
});
