import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import type { AgentWorkflowCheckpoint, AgentWorkflowRunOutput, AgentWorkflowStepResult, AgentWorkflowStreamEvent } from "@future-agi/omega-core";
import type { Config } from "./config.ts";
import { errorMessage, writeFileAtomic } from "./files.ts";
import { formatTime } from "./log.ts";
import type { Actor, NightLog } from "./log.ts";
import { displayPath } from "./paths.ts";
import { buildReport } from "./report.ts";
import { ResultStore } from "./results.ts";
import { StateStore, markProcessed, newShift, nextSlot } from "./state.ts";
import type { SavedCheckpoint, ShiftState } from "./state.ts";
import { issueKey } from "./types.ts";
import type { Issue, IssueRef, IssueSource, Review, Triage } from "./types.ts";
import { WORK_STEPS, runTriageWorkflow } from "./workflow.ts";

const MAX_ATTEMPTS = 3;
/** Waiting in short naps keeps the schedule right after the computer was suspended. */
const MAX_NAP_MS = 30_000;

const STEP_ACTOR: Record<string, Actor> = { triage: "triager", review: "reviewer" };

/** Takes one issue from each repository in turn, so a large backlog does not hold up the others. */
export function takeTurns(lists: Issue[][]): Issue[] {
  const longest = Math.max(0, ...lists.map((list) => list.length));
  return Array.from({ length: longest }, (_, index) => lists.flatMap((list) => list.slice(index, index + 1))).flat();
}

function workSteps(nodeIds: readonly string[]): string[] {
  return WORK_STEPS.filter((step) => nodeIds.includes(step));
}

function describeTriage(triage: Triage): string {
  const duplicates = triage.possibleDuplicates.map(({ number }) => `#${number}`).join(", ") || "none";
  return `${triage.kind}, ${triage.priority} priority, labels to add: ${triage.suggestedLabels.join(", ") || "none"}, possible duplicates: ${duplicates}`;
}

function describeReview(review: Review): string {
  return review.status === "ready" ? "ready, nothing to flag" : `needs a human: ${review.reasons.join("; ")}`;
}

function describeStep(step: AgentWorkflowStepResult): string {
  const { content } = step.output as { content: unknown };
  switch (step.nodeId) {
    case "triage":
      return describeTriage(JSON.parse(content as string) as Triage);
    case "review":
      return describeReview(JSON.parse(content as string) as Review);
    case "record":
      return `result ${(content as { status: string }).status}`;
    default:
      return `"${(content as Issue).title}"`;
  }
}

function describeResume(saved: SavedCheckpoint | undefined): string {
  if (!saved) {
    return "no issue was in progress, continuing the schedule";
  }
  const next = workSteps(saved.checkpoint.nextNodeIds)[0] ?? "the end";
  const done = workSteps(saved.checkpoint.completedNodeIds).join(", ") || "nothing yet";
  return `resuming from ${next} of issue ${issueKey(saved)} (already completed: ${done})`;
}

export class NightShift {
  private readonly config: Config;
  private readonly source: IssueSource;
  private readonly log: NightLog;
  private readonly store: StateStore;
  private readonly results: ResultStore;
  private state: ShiftState;

  constructor(config: Config, source: IssueSource, log: NightLog) {
    this.config = config;
    this.source = source;
    this.log = log;
    this.store = new StateStore(config.runsDir);
    this.results = new ResultStore(config.runsDir);
    this.state = newShift(config, source.description, new Date());
  }

  async run(): Promise<void> {
    await this.startOrContinue();
    while (Date.now() < Date.parse(this.state.endsAt)) {
      const wakeAt = Math.min(Date.parse(this.state.nextCycleAt), Date.parse(this.state.endsAt));
      if (Date.now() < wakeAt) {
        await sleep(Math.min(wakeAt - Date.now(), MAX_NAP_MS));
      } else {
        await this.runCycle();
      }
    }
    this.finish();
  }

  private async startOrContinue(): Promise<void> {
    const previous = this.store.load();
    if (!previous || previous.finishedAt) {
      this.store.clearCheckpoint();
      this.store.save(this.state);
      this.log.write("system", `shift started, ends at ${formatTime(new Date(this.state.endsAt))}, source: ${this.source.description}, repositories: ${this.config.repos.join(", ")}`);
      return;
    }
    this.state = previous;
    const saved = this.store.loadCheckpoint();
    const resumed = describeResume(saved);
    this.state.restarts.push({ at: new Date().toISOString(), lastActiveAt: previous.lastActiveAt, resumed });
    this.store.save(this.state);
    this.log.write("system", `restarted, ${resumed}`);
    this.log.write(
      "system",
      `same shift since ${formatTime(new Date(previous.startedAt))}, ends at ${formatTime(new Date(previous.endsAt))}: ${previous.cyclesDone} cycles and ${previous.processed.length} issues already completed`
    );
    if (saved) {
      await this.processIssue(saved, saved.checkpoint);
    }
  }

  private async runCycle(): Promise<void> {
    const cycle = this.state.cyclesDone + 1;
    this.log.write("system", `cycle ${cycle} started`, { cycle });
    const lists: Issue[][] = [];
    for (const repo of this.config.repos) {
      lists.push(await this.findPending(repo));
    }
    const pending = takeTurns(lists);
    const triaged = await this.processPending(pending);
    this.state.cyclesDone = cycle;
    this.state.waiting = pending.filter((issue) => this.needsWork(issue) && !this.state.failures[issueKey(issue)]).map(issueKey);
    this.state.nextCycleAt = nextSlot(this.state, new Date());
    this.store.save(this.state);
    this.log.write("system", `heartbeat: cycle ${cycle} done, ${triaged} of ${pending.length} pending issues triaged, next cycle at ${formatTime(new Date(this.state.nextCycleAt))}`, { cycle });
  }

  private async findPending(repo: string): Promise<Issue[]> {
    try {
      const { issues, pullRequests, truncated } = await this.source.listIssues(repo);
      const open = issues.filter((issue) => issue.state === "open");
      const pending = open.filter((issue) => this.needsWork(issue));
      this.state.skippedPullRequests[repo] = pullRequests;
      const note = truncated ? ", only the newest items were read" : "";
      this.log.write("system", `${repo}: ${open.length} open issues, ${pending.length} new or updated, ${pullRequests} open pull requests skipped${note}`);
      return pending;
    } catch (error) {
      this.reportError(`could not list the issues of ${repo}: ${errorMessage(error)}`);
      return [];
    }
  }

  private needsWork(issue: Issue): boolean {
    const failure = this.state.failures[issueKey(issue)];
    const gaveUp = failure !== undefined && failure.attempts >= MAX_ATTEMPTS && failure.updatedAt === issue.updatedAt;
    return !gaveUp && !this.results.isCurrent(issue);
  }

  /** Works through the list until the cycle limit, the request budget or the shift runs out. */
  private async processPending(pending: Issue[]): Promise<number> {
    let triaged = 0;
    for (const issue of pending.slice(0, this.config.maxIssuesPerCycle)) {
      const paused = this.source.pausedUntil();
      if (paused) {
        this.log.write("system", `GitHub request budget is used up, waiting until ${formatTime(paused)}; the remaining issues stay pending`);
        break;
      }
      if (Date.now() >= Date.parse(this.state.endsAt)) {
        this.reportError("the shift ended before every pending issue was triaged");
        break;
      }
      triaged += (await this.processIssue(issue)) ? 1 : 0;
    }
    return triaged;
  }

  private async processIssue(ref: IssueRef & { updatedAt?: string }, checkpoint?: AgentWorkflowCheckpoint): Promise<boolean> {
    let failure: { step: string; error: string } | undefined;
    // A finished checkpoint only lacks the bookkeeping below.
    if (checkpoint?.phase !== "finished") {
      failure = await this.runWorkflow(ref, checkpoint);
    }
    if (failure) {
      this.recordFailure(ref, failure);
    } else {
      markProcessed(this.state, ref);
    }
    this.store.save(this.state);
    this.store.clearCheckpoint();
    return failure === undefined;
  }

  private async runWorkflow(ref: IssueRef, checkpoint?: AgentWorkflowCheckpoint): Promise<{ step: string; error: string } | undefined> {
    try {
      const output: AgentWorkflowRunOutput = await runTriageWorkflow(ref, {
        source: this.source,
        results: this.results,
        onEvent: this.createEventHandler(ref),
        checkpoint
      });
      if (output.status === "succeeded") {
        return undefined;
      }
      const failed = output.steps.findLast((step) => step.status === "failed");
      return { step: failed?.nodeId ?? "unknown", error: failed?.error ?? `the workflow ended as ${output.status}` };
    } catch (error) {
      return { step: "unknown", error: errorMessage(error) };
    }
  }

  /** Saves every checkpoint, and logs a step as done only once its checkpoint is on disk. */
  private createEventHandler(ref: IssueRef): (event: AgentWorkflowStreamEvent) => Promise<void> {
    const key = issueKey(ref);
    let finished: AgentWorkflowStepResult | undefined;
    return async (event) => {
      if (event.kind === "workflow.step.started" && WORK_STEPS.includes(event.nodeId ?? "")) {
        await sleep(this.config.stepDelaySeconds * 1000);
      } else if (event.kind === "workflow.step.finished" && WORK_STEPS.includes(event.nodeId ?? "")) {
        finished = event.step;
      } else if (event.kind === "workflow.checkpointed" && event.checkpoint) {
        this.store.saveCheckpoint(ref, event.checkpoint);
        if (finished) {
          const step = finished.nodeId;
          this.log.write(STEP_ACTOR[step] ?? "system", `issue ${key}: ${step} done, checkpoint saved: ${describeStep(finished)}`, { issue: key, step });
          finished = undefined;
        }
      }
    };
  }

  private recordFailure(ref: IssueRef & { updatedAt?: string }, { step, error }: { step: string; error: string }): void {
    const key = issueKey(ref);
    const known = this.source.knownIssues(ref.repo).find((issue) => issue.number === ref.number);
    const updatedAt = ref.updatedAt ?? known?.updatedAt ?? "";
    const previous = this.state.failures[key];
    const attempts = previous?.updatedAt === updatedAt ? previous.attempts + 1 : 1;
    this.state.failures[key] = { repo: ref.repo, number: ref.number, updatedAt, attempts, step, error };
    const plan = attempts < MAX_ATTEMPTS ? "will try again next cycle" : "giving up until the issue changes";
    this.log.write("system", `error: issue ${key} failed at ${step} (attempt ${attempts} of ${MAX_ATTEMPTS}), ${plan}: ${error}`, { issue: key });
  }

  private reportError(message: string): void {
    this.state.errors.push({ at: new Date().toISOString(), message });
    this.store.save(this.state);
    this.log.write("system", `error: ${message}`);
  }

  private finish(): void {
    const finishedAt = new Date().toISOString();
    const file = join(this.config.runsDir, "morning-report.md");
    writeFileAtomic(file, buildReport(this.state, this.results, finishedAt));
    this.log.write("system", `shift finished: ${this.state.cyclesDone} cycles, ${this.state.processed.length} issues triaged, report written to ${displayPath(file)}`);
    this.state.finishedAt = finishedAt;
    this.store.save(this.state);
  }
}
