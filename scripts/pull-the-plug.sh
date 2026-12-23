#!/usr/bin/env bash
# Kills the night shift with SIGKILL in the middle of an issue, starts it again,
# and checks that no finished step ran twice. Uses made-up issues and writes to runs-demo/.
set -euo pipefail
cd "$(dirname "$0")/.."

readonly RUNS=runs-demo
readonly LOG="$RUNS/night-shift.log"
readonly KILL_AFTER='#3: triage done'
readonly COMMAND=(node src/night.ts --config fixtures/demo.config.json --runs-dir "$RUNS")

worker=''
trap '[[ -z "$worker" ]] || kill -9 "$worker" 2>/dev/null || true' EXIT

rm -rf "$RUNS"
echo "== Starting a short shift in the background"
"${COMMAND[@]}" &
worker=$!

for _ in $(seq 1 300); do
  grep -qs "$KILL_AFTER" "$LOG" && break
  sleep 0.1
done
if ! grep -qs "$KILL_AFTER" "$LOG"; then
  echo "FAILED: the shift never reached issue #3" >&2
  exit 1
fi

echo "== Pulling the plug: kill -9 $worker"
kill -9 "$worker"
wait "$worker" 2>/dev/null || true
worker=''
lines_before=$(wc -l < "$LOG")

echo "== Starting it again"
"${COMMAND[@]}"

echo "== Checking the log"
repeated=$(grep -o 'issue .*: [a-z]* done, checkpoint saved' "$LOG" | sort | uniq -d)
if [[ -n "$repeated" ]]; then
  echo "FAILED: these finished steps ran again:" >&2
  echo "$repeated" >&2
  exit 1
fi
if ! tail -n "+$((lines_before + 1))" "$LOG" | head -n 1 | grep -q 'restarted, resuming from review of issue demo/coffee-timer#3'; then
  echo "FAILED: the second run did not resume issue #3 at the review step" >&2
  exit 1
fi
echo "PASSED: issue #3 resumed at the review step and no finished step ran twice"
echo "Report: $RUNS/morning-report.md"
