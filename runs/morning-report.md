# Morning report

- Shift: 2026-12-23 00:45:31 UTC to 2026-12-23 08:00:24 UTC (434.9 minutes)
- Source: GitHub REST API, read-only
- Cycles completed: 11, one every 15 minutes
- Issues triaged: 23
- Open issues not reached: 76
- Restarts: 1
- Open pull requests skipped: Marouane2005/AgentTaint 3, langchain-ai/langgraphjs 151, openai/openai-agents-js 10

## Needs a human

- [langchain-ai/langgraphjs#3630](https://github.com/langchain-ai/langgraphjs/issues/3630) Pregel.\_streamIterator retains StreamMessagesHandler.seen messages and IterableReadableWritableStream closures after stream completion: the kind "bug" is a guess, few signals matched
- [langchain-ai/langgraphjs#3622](https://github.com/langchain-ai/langgraphjs/issues/3622) SDK: StreamController drops lifecycle.code from rootStore.error and submit onError: ask the author for: expected behaviour
- [langchain-ai/langgraphjs#3615](https://github.com/langchain-ai/langgraphjs/issues/3615) AsyncBatchedStore.batch throws inside graph runs; Python's AsyncBatchedBaseStore supports abatch: the kind "feature" is a guess, few signals matched
- [langchain-ai/langgraphjs#3614](https://github.com/langchain-ai/langgraphjs/issues/3614) Swarm handoff drops the source agent's human-approval rule: the kind "bug" is a guess, few signals matched
- [langchain-ai/langgraphjs#3606](https://github.com/langchain-ai/langgraphjs/issues/3606) SDK: run-stream reconnect gives up on "Failed to fetch" because AsyncCaller rethrows it as ConnectionError, ignoring maxReconnectAttempts: the kind "bug" is a guess, few signals matched
- [langchain-ai/langgraphjs#3601](https://github.com/langchain-ai/langgraphjs/issues/3601) Heads-up: LangGraph JS 1.8.0 is an open agent-security benchmark (results before publication): the kind "bug" is a guess, few signals matched; high priority; ask the author for: expected behaviour
- [openai/openai-agents-js#3034](https://github.com/openai/openai-agents-js/issues/3034) OpenAIConversationsSession throws on conversations that contain a developer message: the kind "bug" is a guess, few signals matched
- [langchain-ai/langgraphjs#3577](https://github.com/langchain-ai/langgraphjs/issues/3577) Node recovery can consume an invalid typed interrupt answer: the kind "feature" is a guess, few signals matched
- [langchain-ai/langgraphjs#3576](https://github.com/langchain-ai/langgraphjs/issues/3576) StateGraph assigns message IDs to fields outside its input schema: the kind "bug" is a guess, few signals matched
- [langchain-ai/langgraphjs#3543](https://github.com/langchain-ai/langgraphjs/issues/3543) checkpoint-redis: deleteThread("a") also deletes every thread whose id starts with "a:": the kind "bug" is a guess, few signals matched; ask the author for: expected behaviour
- [langchain-ai/langgraphjs#3532](https://github.com/langchain-ai/langgraphjs/issues/3532) useStream always requests the "values" stream mode when messages are read, even with an explicit streamMode: the kind "docs" is a guess, few signals matched
- [langchain-ai/langgraphjs#3449](https://github.com/langchain-ai/langgraphjs/issues/3449) SubagentDiscovery binds every concurrent subagent from one tool node to the first one's namespace: the kind "bug" is a guess, few signals matched
- [langchain-ai/langgraphjs#3425](https://github.com/langchain-ai/langgraphjs/issues/3425) useStream: a failed thread history load is an unhandled promise rejection: the kind "bug" is a guess, few signals matched
- [langchain-ai/langgraphjs#3418](https://github.com/langchain-ai/langgraphjs/issues/3418) langgraph-api: getState ignores select on the /threads/:thread\_id/state endpoints: the kind "bug" is a guess, few signals matched

## What was done

| Issue | Kind | Priority | Labels to add | Review |
| --- | --- | --- | --- | --- |
| [Marouane2005/AgentTaint#55](https://github.com/Marouane2005/AgentTaint/issues/55) Give the other PyPI packages a short README | docs | low | documentation, packaging | ready |
| [langchain-ai/langgraphjs#3630](https://github.com/langchain-ai/langgraphjs/issues/3630) Pregel.\_streamIterator retains StreamMessagesHandler.seen messages and IterableReadableWritableStream closures after stream completion | bug | medium | bug | needs-human |
| [Marouane2005/AgentTaint#54](https://github.com/Marouane2005/AgentTaint/issues/54) Read the console version chip from the API | feature | low | enhancement, dashboard | ready |
| [langchain-ai/langgraphjs#3627](https://github.com/langchain-ai/langgraphjs/issues/3627) SDK: StreamError drops the error event's extra fields, so isUnknownInterruptError() narrows to an error without reason/interruptIds/pendingIds | bug | medium | bug | ready |
| [Marouane2005/AgentTaint#53](https://github.com/Marouane2005/AgentTaint/issues/53) Have \`agenttaint doctor\` name the policy preset | feature | low | enhancement, cli | ready |
| [langchain-ai/langgraphjs#3622](https://github.com/langchain-ai/langgraphjs/issues/3622) SDK: StreamController drops lifecycle.code from rootStore.error and submit onError | bug | medium | bug | needs-human |
| [Marouane2005/AgentTaint#52](https://github.com/Marouane2005/AgentTaint/issues/52) Point older "not evaluated" notes at the later AgentDojo reports | docs | low | documentation | ready |
| [langchain-ai/langgraphjs#3615](https://github.com/langchain-ai/langgraphjs/issues/3615) AsyncBatchedStore.batch throws inside graph runs; Python's AsyncBatchedBaseStore supports abatch | feature | medium | enhancement | needs-human |
| [Marouane2005/AgentTaint#51](https://github.com/Marouane2005/AgentTaint/issues/51) Add a delete control on the waitlist admin page | feature | low | enhancement, dashboard | ready |
| [langchain-ai/langgraphjs#3614](https://github.com/langchain-ai/langgraphjs/issues/3614) Swarm handoff drops the source agent's human-approval rule | bug | medium | bug | needs-human |
| [langchain-ai/langgraphjs#3606](https://github.com/langchain-ai/langgraphjs/issues/3606) SDK: run-stream reconnect gives up on "Failed to fetch" because AsyncCaller rethrows it as ConnectionError, ignoring maxReconnectAttempts | bug | medium | bug | needs-human |
| [openai/openai-agents-js#3075](https://github.com/openai/openai-agents-js/issues/3075) Approvals inside a namespaced \`Agent.asTool()\` can't be resolved after \`RunState.fromString()\` | bug | medium | bug | ready |
| [langchain-ai/langgraphjs#3601](https://github.com/langchain-ai/langgraphjs/issues/3601) Heads-up: LangGraph JS 1.8.0 is an open agent-security benchmark (results before publication) | bug | high | bug | needs-human |
| [openai/openai-agents-js#3034](https://github.com/openai/openai-agents-js/issues/3034) OpenAIConversationsSession throws on conversations that contain a developer message | bug | medium | bug | needs-human |
| [langchain-ai/langgraphjs#3590](https://github.com/langchain-ai/langgraphjs/issues/3590) A parallel sibling's error can abort a task between its \`Command\` update and its goto, so resume silently drops the goto | bug | medium | bug | ready |
| [openai/openai-agents-js#645](https://github.com/openai/openai-agents-js/issues/645) Add support for adding function call items to conversation history via \`updateHistory\` | feature | medium | none | ready |
| [langchain-ai/langgraphjs#3577](https://github.com/langchain-ai/langgraphjs/issues/3577) Node recovery can consume an invalid typed interrupt answer | feature | medium | enhancement | needs-human |
| [langchain-ai/langgraphjs#3576](https://github.com/langchain-ai/langgraphjs/issues/3576) StateGraph assigns message IDs to fields outside its input schema | bug | medium | bug | needs-human |
| [langchain-ai/langgraphjs#3543](https://github.com/langchain-ai/langgraphjs/issues/3543) checkpoint-redis: deleteThread("a") also deletes every thread whose id starts with "a:" | bug | medium | bug | needs-human |
| [langchain-ai/langgraphjs#3532](https://github.com/langchain-ai/langgraphjs/issues/3532) useStream always requests the "values" stream mode when messages are read, even with an explicit streamMode | docs | low | documentation | needs-human |
| [langchain-ai/langgraphjs#3449](https://github.com/langchain-ai/langgraphjs/issues/3449) SubagentDiscovery binds every concurrent subagent from one tool node to the first one's namespace | bug | medium | bug | needs-human |
| [langchain-ai/langgraphjs#3425](https://github.com/langchain-ai/langgraphjs/issues/3425) useStream: a failed thread history load is an unhandled promise rejection | bug | medium | bug | needs-human |
| [langchain-ai/langgraphjs#3418](https://github.com/langchain-ai/langgraphjs/issues/3418) langgraph-api: getState ignores select on the /threads/:thread\_id/state endpoints | bug | medium | bug | needs-human |

## Left for the next shift

- langchain-ai/langgraphjs#3352
- langchain-ai/langgraphjs#3345
- langchain-ai/langgraphjs#3314
- langchain-ai/langgraphjs#3307
- langchain-ai/langgraphjs#3290
- langchain-ai/langgraphjs#3264
- langchain-ai/langgraphjs#3256
- langchain-ai/langgraphjs#3250
- langchain-ai/langgraphjs#3234
- langchain-ai/langgraphjs#3232
- langchain-ai/langgraphjs#3205
- langchain-ai/langgraphjs#3202
- langchain-ai/langgraphjs#3199
- langchain-ai/langgraphjs#3197
- langchain-ai/langgraphjs#3196
- langchain-ai/langgraphjs#3195
- langchain-ai/langgraphjs#3194
- langchain-ai/langgraphjs#3188
- langchain-ai/langgraphjs#3176
- langchain-ai/langgraphjs#3175
- langchain-ai/langgraphjs#3166
- langchain-ai/langgraphjs#3150
- langchain-ai/langgraphjs#3104
- langchain-ai/langgraphjs#3097
- langchain-ai/langgraphjs#3078
- langchain-ai/langgraphjs#3070
- langchain-ai/langgraphjs#3069
- langchain-ai/langgraphjs#3068
- langchain-ai/langgraphjs#3053
- langchain-ai/langgraphjs#3033
- langchain-ai/langgraphjs#2990
- langchain-ai/langgraphjs#2947
- langchain-ai/langgraphjs#2939
- langchain-ai/langgraphjs#2916
- langchain-ai/langgraphjs#2909
- langchain-ai/langgraphjs#2908
- langchain-ai/langgraphjs#2907
- langchain-ai/langgraphjs#2898
- langchain-ai/langgraphjs#2897
- langchain-ai/langgraphjs#2895
- langchain-ai/langgraphjs#2880
- langchain-ai/langgraphjs#2878
- langchain-ai/langgraphjs#2873
- langchain-ai/langgraphjs#2859
- langchain-ai/langgraphjs#2840
- langchain-ai/langgraphjs#2752
- langchain-ai/langgraphjs#2725
- langchain-ai/langgraphjs#2721
- langchain-ai/langgraphjs#2716
- langchain-ai/langgraphjs#2693
- langchain-ai/langgraphjs#2656
- langchain-ai/langgraphjs#2646
- langchain-ai/langgraphjs#2633
- langchain-ai/langgraphjs#2589
- langchain-ai/langgraphjs#2574
- langchain-ai/langgraphjs#2502
- langchain-ai/langgraphjs#2446
- langchain-ai/langgraphjs#2017
- langchain-ai/langgraphjs#1820
- langchain-ai/langgraphjs#1769
- langchain-ai/langgraphjs#1746
- langchain-ai/langgraphjs#1739
- langchain-ai/langgraphjs#1738
- langchain-ai/langgraphjs#1700
- langchain-ai/langgraphjs#1533
- langchain-ai/langgraphjs#1524
- langchain-ai/langgraphjs#1494
- langchain-ai/langgraphjs#1303
- langchain-ai/langgraphjs#1178
- langchain-ai/langgraphjs#1158
- langchain-ai/langgraphjs#1141
- langchain-ai/langgraphjs#879
- langchain-ai/langgraphjs#777
- langchain-ai/langgraphjs#595
- langchain-ai/langgraphjs#594
- langchain-ai/langgraphjs#536

## Errors

- 2026-12-23 08:00:24 UTC: the shift ended before every pending issue was triaged

## Restarts

- 2026-12-23 00:46:14 UTC: resuming from triage of issue langchain-ai/langgraphjs#3630 (already completed: fetch). Last saved activity before it: 2026-12-23 00:46:01 UTC, so the process was down for at most 0.2 minutes.

Kinds, priorities and duplicates are suggestions made by fixed rules. Nothing was posted to GitHub.
