import { rmSync } from "node:fs";
import { join } from "node:path";
import type { AgentWorkflowCheckpoint } from "@future-agi/omega-core";
import type { Config } from "./config.ts";
import { readJson, writeJsonAtomic } from "./files.ts";
import { issueKey } from "./types.ts";
import type { IssueRef } from "./types.ts";

export type Failure = IssueRef & { updatedAt: string; attempts: number; step: string; error: string };
export type Restart = { at: string; lastActiveAt: string; resumed: string };

/** What a restarted process needs to continue the same shift. */
export type ShiftState = {
  startedAt: string;
  endsAt: string;
  intervalMinutes: number;
  source: string;
  cyclesDone: number;
  nextCycleAt: string;
  lastActiveAt: string;
  processed: (IssueRef & { at: string })[];
  /** Issues the last cycle found but did not get to. */
  waiting: string[];
  failures: Record<string, Failure>;
  errors: { at: string; message: string }[];
  skippedPullRequests: Record<string, number>;
  restarts: Restart[];
  finishedAt?: string;
};

export type SavedCheckpoint = IssueRef & { checkpoint: AgentWorkflowCheckpoint };

export function newShift(config: Config, source: string, now: Date): ShiftState {
  const startedAt = now.toISOString();
  return {
    startedAt,
    endsAt: new Date(now.getTime() + config.hours * 3_600_000).toISOString(),
    intervalMinutes: config.intervalMinutes,
    source,
    cyclesDone: 0,
    nextCycleAt: startedAt,
    lastActiveAt: startedAt,
    processed: [],
    waiting: [],
    failures: {},
    errors: [],
    skippedPullRequests: {},
    restarts: []
  };
}

/** The next slot of the schedule after `now`. Slots missed while the process was down are skipped. */
export function nextSlot(state: ShiftState, now: Date): string {
  const interval = state.intervalMinutes * 60_000;
  const start = Date.parse(state.startedAt);
  const slotsPassed = Math.floor((now.getTime() - start) / interval);
  return new Date(start + (slotsPassed + 1) * interval).toISOString();
}

export function markProcessed(state: ShiftState, ref: IssueRef): void {
  const key = issueKey(ref);
  state.processed = state.processed.filter((entry) => issueKey(entry) !== key);
  state.processed.push({ repo: ref.repo, number: ref.number, at: new Date().toISOString() });
  delete state.failures[key];
}

/** The shift state and the checkpoint of the issue in progress, both on disk. */
export class StateStore {
  private readonly stateFile: string;
  private readonly checkpointFile: string;

  constructor(runsDir: string) {
    this.stateFile = join(runsDir, "state.json");
    this.checkpointFile = join(runsDir, "checkpoint.json");
  }

  load(): ShiftState | undefined {
    return readJson<ShiftState>(this.stateFile);
  }

  save(state: ShiftState): void {
    state.lastActiveAt = new Date().toISOString();
    writeJsonAtomic(this.stateFile, state);
  }

  /** A damaged file counts as no checkpoint: the issue is then triaged again from its first step. */
  loadCheckpoint(): SavedCheckpoint | undefined {
    try {
      const saved = readJson<SavedCheckpoint>(this.checkpointFile);
      return Array.isArray(saved?.checkpoint?.nextNodeIds) && Array.isArray(saved.checkpoint.completedNodeIds) ? saved : undefined;
    } catch {
      return undefined;
    }
  }

  saveCheckpoint(ref: IssueRef, checkpoint: AgentWorkflowCheckpoint): void {
    writeJsonAtomic(this.checkpointFile, { repo: ref.repo, number: ref.number, checkpoint });
  }

  clearCheckpoint(): void {
    rmSync(this.checkpointFile, { force: true });
  }
}
