import { parseArgs } from "node:util";
import { StartupError } from "./errors.ts";
import { readJson } from "./files.ts";
import { resolveUserPath } from "./paths.ts";

export type Config = {
  repos: string[];
  hours: number;
  intervalMinutes: number;
  stepDelaySeconds: number;
  maxIssuesPerCycle: number;
  cacheMinutes: number;
  runsDir: string;
  /** A local file with made-up issues, used instead of GitHub by the demo and the tests. */
  fixture?: string;
};

const DEFAULTS = {
  hours: 7,
  intervalMinutes: 15,
  stepDelaySeconds: 0,
  maxIssuesPerCycle: 10,
  cacheMinutes: 5,
  runsDir: "runs"
};

const OPTIONS = {
  config: { type: "string", default: "nightshift.config.json" },
  hours: { type: "string" },
  "interval-minutes": { type: "string" },
  "step-delay-seconds": { type: "string" },
  "runs-dir": { type: "string" }
} as const;

const REPO_NAME = /^[\w-][\w.-]*\/[\w-][\w.-]*$/;

function toNumber(name: string, value: string | number, allowZero = false): number {
  const number = Number(value);
  const valid = Number.isFinite(number) && (number > 0 || (allowZero && number === 0));
  if (!valid) {
    throw new StartupError(`${name} must be a ${allowZero ? "number of 0 or more" : "positive number"}`);
  }
  return number;
}

function parseFlags(args: string[]) {
  try {
    return parseArgs({ args, options: OPTIONS }).values;
  } catch {
    const flags = Object.keys(OPTIONS).map((name) => `--${name}`);
    throw new StartupError(`the command line is not valid, the options are ${flags.join(", ")}, each with a value`);
  }
}

function readConfigFile(path: string): Partial<Config> {
  let file: Partial<Config> | undefined;
  try {
    file = readJson<Partial<Config>>(resolveUserPath("--config", path));
  } catch (error) {
    throw error instanceof SyntaxError ? new StartupError("the config file is not valid JSON") : error;
  }
  if (!file) {
    throw new StartupError("the config file was not found, check --config and the current directory");
  }
  return file;
}

/** Command-line flags win over environment variables, which win over the config file. */
export function loadConfig(args: string[], env: NodeJS.ProcessEnv): Config {
  const values = parseFlags(args);
  const base: Partial<Config> & typeof DEFAULTS = { ...DEFAULTS, ...readConfigFile(values.config) };
  const repos = base.repos ?? [];
  if (repos.length === 0 || !repos.every((repo) => REPO_NAME.test(repo))) {
    throw new StartupError('the config file needs a "repos" list of "owner/name" entries');
  }
  return {
    repos,
    hours: toNumber("hours", values.hours ?? env.NIGHTSHIFT_HOURS ?? base.hours),
    intervalMinutes: toNumber("interval-minutes", values["interval-minutes"] ?? env.NIGHTSHIFT_INTERVAL_MINUTES ?? base.intervalMinutes),
    stepDelaySeconds: toNumber("step-delay-seconds", values["step-delay-seconds"] ?? env.NIGHTSHIFT_STEP_DELAY_SECONDS ?? base.stepDelaySeconds, true),
    maxIssuesPerCycle: toNumber("maxIssuesPerCycle", base.maxIssuesPerCycle),
    cacheMinutes: toNumber("cacheMinutes", base.cacheMinutes, true),
    runsDir: resolveUserPath("the runs directory", values["runs-dir"] ?? env.NIGHTSHIFT_RUNS_DIR ?? base.runsDir),
    fixture: base.fixture === undefined ? undefined : resolveUserPath("the fixture file", base.fixture)
  };
}
