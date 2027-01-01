#!/bin/bash
# one try at one ticket, by a fixer that has not seen the answers. usage: fix.sh <n> <try>
N=$1; T=${2:-1}; B=/tmp/p4; O=$B/out/T$N; mkdir -p $O $B/log
{ cat $B/FIXER.md; echo; cat $B/tickets/T$N.md; echo; echo "Your output folder: $O"; [ -f $O/feedback.md ] && { echo; echo "## Feedback on your last try"; cat $O/feedback.md; }; } > $B/log/prompt-T$N-$T.md
export RUST_LOG=warn; S=$(date +%s); CODEX_SQLITE_HOME=/tmp/cxsql-oauth CODEX_HOME=/home/vinta/.codex-oauth $B/tools/fixer-box.sh timeout 2400 codex --no-daemon exec --json --ephemeral --skip-git-repo-check --sandbox danger-full-access -m gpt-6.2-sol -c model_reasoning_effort=medium -C $B - < $B/log/prompt-T$N-$T.md > $B/log/fix-T$N-$T.jsonl 2> $B/log/fix-T$N-$T.err
E=$(date +%s); echo "{\"ticket\":$N,\"try\":$T,\"seconds\":$((E-S)),\"usage\":$(command grep -o '"usage":{[^}]*}' $B/log/fix-T$N-$T.jsonl | tail -1 | sed 's/"usage"://' )}" | tee $B/log/fix-T$N-$T.time.json
