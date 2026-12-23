# Night Shift Agents

Two [Omega](https://github.com/future-agi/omega) agents that triage GitHub issues overnight. They work
unattended for about seven hours, save their progress after every step, and leave a report for the morning.
If the process is killed, starting it again continues from the last saved step.

Built for the Night Shift hackathon: "Build AI agents that work while you sleep".

## The agents

| Agent | Job | Omega tools |
| --- | --- | --- |
| Triager | Decides the kind (bug, feature, docs, question), priority and labels, lists possible duplicates, and notes missing reproduction details | `classify_issue`, `find_similar_issues` |
| Reviewer | Checks the triager's answer, compares the duplicates again with a second measure, and flags what needs a human | `find_concerns`, `confirm_duplicates` |

Each issue goes through one Omega workflow:

```text
fetch -> triage (Triager) -> review (Reviewer) -> record
```

The agents run on `OmegaRuntime`, and `AgentWorkflowRunner` passes the triager's answer to the reviewer.
Both agents decide by fixed rules, plugged into Omega as model providers. They do not call a language model,
so no API key is needed and the same issue always gets the same answer.

The agents only read from GitHub. They never post a comment, a label or anything else.

## Run it

You need Node.js 22.18 or newer.

```bash
npm install
npm run night
```

The default repositories were picked to give the agents a real backlog, about 100 open issues in December 2026:

| Repository | Why | Open issues |
| --- | --- | --- |
| [Marouane2005/AgentTaint](https://github.com/Marouane2005/AgentTaint) | The author's own project | 5 |
| [langchain-ai/langgraphjs](https://github.com/langchain-ai/langgraphjs) | A busy agent framework with a long backlog of bug reports | 91 |
| [openai/openai-agents-js](https://github.com/openai/openai-agents-js) | A related framework with few open issues, so new ones stand out | 3 |

The agents take two issues per cycle and switch between repositories, so the work is spread over the night.
A seven-hour shift has 28 cycles and reaches up to 56 issues. The report lists the rest, and the next shift
continues with them. To reach more in one night, raise `maxIssuesPerCycle`. Every cycle also looks for new
issues, and triages an issue again when it was updated.

The repositories and timing are in `nightshift.config.json`. Flags override environment variables, which
override the file:

| Flag | Environment variable | Default |
| --- | --- | --- |
| `--hours` | `NIGHTSHIFT_HOURS` | 7 |
| `--interval-minutes` | `NIGHTSHIFT_INTERVAL_MINUTES` | 15 |
| `--step-delay-seconds` | `NIGHTSHIFT_STEP_DELAY_SECONDS` | 0 |
| `--runs-dir` | `NIGHTSHIFT_RUNS_DIR` | `runs` |

Start it from the project folder. `--runs-dir` accepts `runs`, `runs-demo` or `runs-demo/short`, and `--config`
accepts `nightshift.config.json` or `fixtures/demo.config.json`. The list is fixed in `src/paths.ts`, so a wrong
value can never make the agents read or write anywhere else.

A two-minute run on real GitHub data:

```bash
npm run night -- --hours 0.034 --interval-minutes 1 --runs-dir runs-demo/short
```

For a whole night, keep the computer awake and let the shell start the process again if it dies:

```bash
until npm run night; do sleep 5; done
```

The loop ends when the shift is finished. A restarted process keeps the original start and end time, so new
`--hours` and `--interval-minutes` values only apply to the next shift.

## Pull the plug

```bash
npm run demo
```

The demo uses made-up issues and takes about 30 seconds. It kills the process with `SIGKILL` in the middle of
issue #3, starts it again, and fails if a finished step ran twice.

To try it on a real run, slow the steps down so there is time to interrupt one:

```bash
npm run night -- --step-delay-seconds 10
kill -9 "$(cat runs/night.lock)"   # in a second terminal
npm run night
```

The log then shows where it continued:

```text
2026-12-23 00:37:37 UTC  triager  issue demo/coffee-timer#3: triage done, checkpoint saved: docs, low priority, ...
2026-12-23 00:37:39 UTC  system  restarted, resuming from review of issue demo/coffee-timer#3 (already completed: fetch, triage)
2026-12-23 00:37:39 UTC  reviewer  issue demo/coffee-timer#3: review done, checkpoint saved: ready, nothing to flag
```

How it works:

- After every step, Omega emits a checkpoint. It is written to a temp file, flushed and renamed before the
  next step starts.
- A step is logged as done only after its checkpoint is saved. A step that was interrupted halfway runs again.
- A finished issue is skipped until it changes on GitHub. Recording a result twice changes nothing.
- The shift itself (start, end, cycles, next cycle) is saved the same way.

## What it writes

| File | Content |
| --- | --- |
| `runs/night-shift.log` | One timestamped line per event, with a heartbeat every cycle |
| `runs/night-shift.jsonl` | The same events as JSON |
| `runs/triage/<owner>/<repo>/issue-<n>.json` | The result for one issue |
| `runs/morning-report.md` | What was done, what needs a human, errors and restarts |
| `runs/state.json` | The state of the shift |
| `runs/checkpoint.json` | The issue in progress, only while there is one |

## Limits

- GitHub allows 60 requests an hour without a login. Responses are cached, and the agents stop asking when
  five requests are left, then continue in a later cycle.
- With the default settings a cycle needs about 7 requests, so about 28 an hour.
- Only the newest 500 open issues and pull requests of a repository are read. Pull requests are counted, not triaged.
- Closed issues are not read, so a duplicate of a closed issue is not noticed.
- The rules match English keywords and do not read comments, so the results are suggestions.
- An issue that fails three times is left alone until it changes, and is listed in the report.

## Tests

```bash
npm test
npm run typecheck
```

The tests cover classification, duplicates, the settings, the log format, the request budget, and resuming after a `SIGKILL`
between steps.

## License

[MIT](LICENSE)
