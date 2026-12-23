import {
  AgentWorkflowRunner,
  OmegaRuntime,
  ProviderRegistry,
  ToolRegistry,
  agentStep,
  defineWorkflow,
  inputStep,
  outputStep,
  tool,
  toolStep
} from "@future-agi/omega-core";
import type { AgentWorkflowCheckpoint, AgentWorkflowRunOutput, AgentWorkflowStreamEventHandler, JsonObject, ToolDefinition } from "@future-agi/omega-core";
import { REVIEWER, TRIAGER, createRuleModels } from "./agents.ts";
import { classifyIssue } from "./classify.ts";
import type { ResultStore } from "./results.ts";
import { findConcerns } from "./review.ts";
import { confirmDuplicates, findSimilarIssues } from "./similarity.ts";
import type { Issue, IssueRef, IssueSource, Review, Triage } from "./types.ts";

/** The steps that do work, in order. */
export const WORK_STEPS = ["fetch", "triage", "review", "record"];

type IssueInput = { issue: Issue };
type TriagedInput = IssueInput & { triage: Triage };
type RecordInput = { issue: Issue; triage: string; review: string };

function objectSchema(types: Record<string, string>): JsonObject {
  const properties = Object.fromEntries(Object.entries(types).map(([name, type]) => [name, { type }]));
  return { type: "object", properties, required: Object.keys(types) };
}

const ISSUE_SCHEMA = objectSchema({ issue: "object" });
const TRIAGED_SCHEMA = objectSchema({ issue: "object", triage: "object" });
const READ_ONLY = { readOnly: true, idempotent: true };

function createTools(source: IssueSource, results: ResultStore): ToolDefinition[] {
  return [
    tool<IssueRef, Issue>({
      name: "fetch_issue",
      description: "Read one issue.",
      inputSchema: objectSchema({ repo: "string", number: "number" }),
      annotations: READ_ONLY,
      execute: ({ repo, number }) => source.getIssue({ repo, number })
    }),
    tool({
      name: "classify_issue",
      description: "Classify an issue: kind, priority, labels and missing information.",
      inputSchema: ISSUE_SCHEMA,
      annotations: READ_ONLY,
      execute: ({ issue }: IssueInput) => classifyIssue(issue)
    }),
    tool({
      name: "find_similar_issues",
      description: "Find older issues of the same repository that look alike.",
      inputSchema: ISSUE_SCHEMA,
      annotations: READ_ONLY,
      execute: ({ issue }: IssueInput) => ({ issues: findSimilarIssues(issue, source.knownIssues(issue.repo)) })
    }),
    tool({
      name: "find_concerns",
      description: "List what a person should check in a triage.",
      inputSchema: TRIAGED_SCHEMA,
      annotations: READ_ONLY,
      execute: ({ issue, triage }: TriagedInput) => ({ reasons: findConcerns(issue, triage) })
    }),
    tool({
      name: "confirm_duplicates",
      description: "Compare the possible duplicates again with a second measure.",
      inputSchema: TRIAGED_SCHEMA,
      annotations: READ_ONLY,
      execute: ({ issue, triage }: TriagedInput) => ({
        issues: confirmDuplicates(issue, triage.possibleDuplicates, source.knownIssues(issue.repo))
      })
    }),
    tool({
      name: "record_result",
      description: "Save the reviewed triage to a local file.",
      inputSchema: objectSchema({ issue: "object", triage: "string", review: "string" }),
      annotations: { readOnly: false, idempotent: true },
      execute: ({ issue, triage, review }: RecordInput) => {
        const { body: _body, ...summary } = issue;
        const status = results.record({
          issue: summary,
          triage: JSON.parse(triage) as Triage,
          review: JSON.parse(review) as Review,
          recordedAt: new Date().toISOString()
        });
        return { status };
      }
    })
  ] as ToolDefinition[];
}

const triageWorkflow = defineWorkflow({
  id: "issue-triage",
  name: "Issue triage",
  steps: [
    inputStep(),
    toolStep("fetch", "fetch_issue", {
      arguments: { repo: "{{input.repo}}", number: "{{input.number}}" },
      retry: { maxAttempts: 3, backoffMs: 2000 }
    }),
    agentStep("triage", TRIAGER, { input: '{"issue": {{nodes.fetch.content}}}' }),
    agentStep("review", REVIEWER, { input: '{"issue": {{nodes.fetch.content}}, "triage": {{nodes.triage.content}}}' }),
    toolStep("record", "record_result", {
      arguments: { issue: "{{nodes.fetch.content}}", triage: "{{nodes.triage.content}}", review: "{{nodes.review.content}}" }
    }),
    outputStep("final", { inputFrom: "nodes.record.content" })
  ]
}).workflow;

export type RunWorkflowOptions = {
  source: IssueSource;
  results: ResultStore;
  onEvent: AgentWorkflowStreamEventHandler;
  checkpoint?: AgentWorkflowCheckpoint;
};

/** Runs the triage of one issue on Omega, from the start or from a saved checkpoint. */
export function runTriageWorkflow(ref: IssueRef, options: RunWorkflowOptions): Promise<AgentWorkflowRunOutput> {
  const tools = new ToolRegistry();
  for (const definition of createTools(options.source, options.results)) {
    tools.register(definition);
  }
  const providers = new ProviderRegistry();
  for (const model of createRuleModels()) {
    providers.register(model);
  }
  const runner = new AgentWorkflowRunner({
    runtime: new OmegaRuntime({ tools, providers }),
    agents: [TRIAGER, REVIEWER],
    // Every tool here is safe to repeat, so the checkpoints are enough to resume from.
    journal: false,
    onEvent: options.onEvent
  });
  const input = { input: { repo: ref.repo, number: ref.number } };
  return options.checkpoint
    ? runner.resume(triageWorkflow, input, { checkpoint: options.checkpoint })
    : runner.run(triageWorkflow, input);
}
