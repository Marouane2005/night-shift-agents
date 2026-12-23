import { resolve } from "node:path";
import { StartupError } from "./errors.ts";

/** The only files and folders the settings can name, relative to the current directory. */
const CONFIG_FILES = ["nightshift.config.json", "fixtures/demo.config.json"];
const RUNS_FOLDERS = ["runs", "runs-demo", "runs-demo/short"];
const FIXTURE_FILES = ["fixtures/demo-issues.json"];

/**
 * Finds the known path that a setting names. The result is always an entry of the list, never the
 * given text, so a setting cannot lead to any other place on the disk.
 */
function pickKnownPath(name: string, value: unknown, known: string[]): string {
  for (const path of known) {
    if (typeof value === "string" && resolve(value) === resolve(path)) {
      return path;
    }
  }
  throw new StartupError(`${name} must be one of: ${known.join(", ")}`);
}

export function pickConfigFile(value: unknown): string {
  return pickKnownPath("--config", value, CONFIG_FILES);
}

export function pickRunsFolder(value: unknown): string {
  return pickKnownPath("the runs directory", value, RUNS_FOLDERS);
}

export function pickFixtureFile(value: unknown): string {
  return pickKnownPath("the fixture file", value, FIXTURE_FILES);
}
