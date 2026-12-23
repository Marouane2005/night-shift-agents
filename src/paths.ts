import { homedir, tmpdir } from "node:os";
import { relative, resolve, sep } from "node:path";
import { StartupError } from "./errors.ts";

function isInside(folder: string, path: string): boolean {
  const root = resolve(folder);
  const prefix = root.endsWith(sep) ? root : `${root}${sep}`;
  return path === root || path.startsWith(prefix);
}

/**
 * Turns a path from the command line, the environment or the config file into an absolute one. It
 * must lead into the working directory, the home directory or the temp directory, so a wrong value
 * cannot reach system files.
 */
export function resolveUserPath(name: string, value: unknown): string {
  if (typeof value !== "string" || value === "" || value.includes("\0")) {
    throw new StartupError(`${name} is not a valid path`);
  }
  const path = resolve(value);
  if (!isInside(process.cwd(), path) && !isInside(homedir(), path) && !isInside(tmpdir(), path)) {
    throw new StartupError(`${name} must be inside the working directory, the home directory or the temp directory`);
  }
  return path;
}

/** Shows a path relative to the working directory when it is inside it, so logs stay free of local folder names. */
export function displayPath(path: string): string {
  return isInside(process.cwd(), path) ? relative(process.cwd(), path) || "." : path;
}
