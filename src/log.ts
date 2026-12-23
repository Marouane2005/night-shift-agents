import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

export type Actor = "system" | "triager" | "reviewer";
export type LogFields = Record<string, string | number>;

export function formatTime(date: Date): string {
  return `${date.toISOString().slice(0, 19).replace("T", " ")} UTC`;
}

/** Issue titles come from strangers: keep each event on one line and drop control characters. */
function singleLine(text: string): string {
  return text.replace(/[\p{Cc}\s]+/gu, " ").trim();
}

export function formatLine(date: Date, actor: Actor, message: string): string {
  return `${formatTime(date)}  ${actor}  ${singleLine(message)}`;
}

/** Append-only log, as text and as JSON lines. */
export class NightLog {
  private readonly textFile: string;
  private readonly jsonFile: string;

  constructor(runsDir: string) {
    mkdirSync(runsDir, { recursive: true });
    this.textFile = join(runsDir, "night-shift.log");
    this.jsonFile = join(runsDir, "night-shift.jsonl");
  }

  write(actor: Actor, message: string, fields: LogFields = {}): void {
    const now = new Date();
    const line = formatLine(now, actor, message);
    appendFileSync(this.textFile, `${line}\n`, { flush: true });
    const record = { ...fields, time: now.toISOString(), actor, message: singleLine(message) };
    appendFileSync(this.jsonFile, `${JSON.stringify(record)}\n`, { flush: true });
    console.log(line);
  }
}
