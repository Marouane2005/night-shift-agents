import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { loadConfig } from "../src/config.ts";
import { StartupError, describeFatalError } from "../src/errors.ts";
import { displayPath } from "../src/paths.ts";
import { makeTempDir } from "./helpers.ts";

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
  assert.equal(loadConfig([], {}).runsDir, resolve("runs"));
  const env = { NIGHTSHIFT_RUNS_DIR: "runs-env", NIGHTSHIFT_HOURS: "3" };
  assert.equal(loadConfig([], env).runsDir, resolve("runs-env"));
  const config = loadConfig(["--runs-dir", "runs-flag"], env);
  assert.deepEqual([config.runsDir, config.hours], [resolve("runs-flag"), 3]);
});

test("accepts a temp directory and rejects paths that lead elsewhere", (context) => {
  const directory = makeTempDir(context);
  assert.equal(loadConfig(["--runs-dir", directory], {}).runsDir, directory);
  for (const path of ["/etc/night", `${directory}/../../../../etc/night`, "runs\0", ""]) {
    assert.match(failure(() => loadConfig(["--runs-dir", path], {})), /^the runs directory /);
  }
  assert.match(failure(() => loadConfig(["--config", "/etc/passwd"], {})), /^--config must be inside/);
});

test("startup errors are clear and do not repeat what was passed in", (context) => {
  const file = join(makeTempDir(context), "config.json");
  writeFileSync(file, '{"token": s3cret}');
  const messages = [
    failure(() => loadConfig([], { NIGHTSHIFT_HOURS: "s3cret" })),
    failure(() => loadConfig(["--s3cret"], {})),
    failure(() => loadConfig(["--config", "s3cret.json"], {})),
    failure(() => loadConfig(["--config", file], {}))
  ];
  assert.match(messages[0], /hours must be a positive number/);
  assert.match(messages[1], /--interval-minutes/);
  assert.match(messages[2], /config file was not found/);
  assert.match(messages[3], /not valid JSON/);
  assert.ok(messages.every((message) => !message.includes("s3cret")));
});

test("an unexpected error is reduced to its type and code", () => {
  const error = Object.assign(new Error("open '/home/me/s3cret'"), { code: "EACCES", syscall: "open" });
  assert.equal(describeFatalError(error), "unexpected Error (EACCES during open)");
  assert.equal(describeFatalError("s3cret"), "unexpected error");
});

test("paths in the project are shown without the local folder", () => {
  assert.equal(displayPath(resolve("runs/morning-report.md")), join("runs", "morning-report.md"));
});
