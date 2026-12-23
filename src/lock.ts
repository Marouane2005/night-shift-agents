import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

function readOwner(file: string): number | undefined {
  try {
    return Number(readFileSync(file, "utf8")) || undefined;
  } catch {
    return undefined;
  }
}

/**
 * Keeps two processes from working in the same folder. The file holds the process id, and the lock
 * of a killed process is taken over. Returns the function that releases it.
 */
export function takeLock(runsDir: string): () => void {
  mkdirSync(runsDir, { recursive: true });
  const file = join(runsDir, "night.lock");
  const owner = readOwner(file);
  if (owner !== undefined && owner !== process.pid && isRunning(owner)) {
    throw new Error(`Process ${owner} is already working in ${runsDir}. Stop it first, or delete ${file} if that process is something else.`);
  }
  writeFileSync(file, `${process.pid}\n`);
  return () => rmSync(file, { force: true });
}
