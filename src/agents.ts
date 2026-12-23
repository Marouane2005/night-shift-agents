import type { AgentSpec, JsonObject, JsonValue, Message, ModelProvider, ModelRequest, ModelResponse } from "@future-agi/omega-core";
import { decideReview } from "./review.ts";
import type { Classification, SimilarIssue } from "./types.ts";

export const TRIAGER: AgentSpec = {
  id: "triager",
  name: "Triager",
  instructions: "Classify the GitHub issue and list possible duplicates. Use both tools, then answer with the triage as JSON.",
  model: "triager-rules",
  tools: ["classify_issue", "find_similar_issues"]
};

export const REVIEWER: AgentSpec = {
  id: "reviewer",
  name: "Reviewer",
  instructions: "Check the triager's work on the GitHub issue, confirm or drop its duplicates, and flag what needs a human. Answer with the review as JSON.",
  model: "reviewer-rules",
  tools: ["find_concerns", "confirm_duplicates"]
};

type Compose = (toolResults: JsonValue[]) => JsonObject;

/**
 * An Omega model provider that decides by fixed rules instead of a hosted model, so the night
 * needs no API key. It asks for each of the agent's tools in turn, then composes the answer.
 */
class RulesModel implements ModelProvider {
  readonly id: string;
  readonly supports = ["text"] as const;
  readonly billing = "free" as const;
  private readonly compose: Compose;

  constructor(id: string, compose: Compose) {
    this.id = id;
    this.compose = compose;
  }

  async generate(request: ModelRequest): Promise<ModelResponse> {
    const taskIndex = request.messages.findLastIndex((message) => message.role === "user");
    const task = parseContent(request.messages[taskIndex]) as JsonObject;
    const results = request.messages.slice(taskIndex + 1).filter((message) => message.role === "tool").map(parseContent);
    const nextTool = request.agent.tools?.[results.length];
    if (nextTool) {
      return { content: "", toolCalls: [{ id: `${nextTool}-call`, name: nextTool, arguments: task }] };
    }
    return { content: JSON.stringify(this.compose(results)) };
  }
}

function parseContent(message: Message): JsonValue {
  if (typeof message.content !== "string") {
    throw new TypeError("The rules model only reads text messages");
  }
  return JSON.parse(message.content) as JsonValue;
}

export function createRuleModels(): ModelProvider[] {
  return [
    new RulesModel("triager-rules", ([classification, similar]) => ({
      ...(classification as Classification),
      possibleDuplicates: (similar as { issues: SimilarIssue[] }).issues
    })),
    new RulesModel("reviewer-rules", ([concerns, duplicates]) =>
      decideReview((concerns as { reasons: string[] }).reasons, (duplicates as { issues: SimilarIssue[] }).issues)
    )
  ];
}
