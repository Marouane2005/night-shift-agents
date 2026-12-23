import { join } from "node:path";
import { loadConfig } from "./config.ts";
import type { Config } from "./config.ts";
import { describeFatalError } from "./errors.ts";
import { FixtureSource } from "./fixture.ts";
import { GitHubSource } from "./github.ts";
import { takeLock } from "./lock.ts";
import { NightLog } from "./log.ts";
import { NightShift } from "./shift.ts";

const SIGNAL_EXIT_CODES = { SIGINT: 130, SIGTERM: 143 } as const;

function stopCleanlyOnSignals(log: NightLog, releaseLock: () => void): void {
  for (const [signal, code] of Object.entries(SIGNAL_EXIT_CODES)) {
    process.once(signal, () => {
      log.write("system", `stopped by ${signal}, start again to continue from the last saved step`);
      releaseLock();
      process.exit(code);
    });
  }
}

async function startNight(config: Config): Promise<void> {
  const releaseLock = takeLock(config.runsDir);
  try {
    const log = new NightLog(config.runsDir);
    stopCleanlyOnSignals(log, releaseLock);
    const source = config.fixture
      ? new FixtureSource(config.fixture)
      : new GitHubSource({ cacheDir: join(config.runsDir, "cache"), cacheMinutes: config.cacheMinutes });
    await new NightShift(config, source, log).run();
  } finally {
    releaseLock();
  }
}

try {
  await startNight(loadConfig(process.argv.slice(2), process.env));
} catch (error) {
  console.error(`Night shift stopped: ${describeFatalError(error)}`);
  process.exitCode = 1;
}
