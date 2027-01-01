#!/bin/bash
# Run a command where the sealed answers, the planter's logs and the clean copy do not exist.
H=/home/vinta; A=(); for d in $H/.claude $H/.council-worktrees $H/vintinuum-data $H/vintinuum $H/.council-rescue; do [ -d $d ] && A+=(--tmpfs $d); done
exec bwrap --bind / / --dev-bind /dev /dev --tmpfs /tmp --bind /tmp/p4 /tmp/p4 --bind /tmp/cxsql-oauth /tmp/cxsql-oauth --tmpfs /tmp/p4/snap --tmpfs /tmp/p4/build --tmpfs /tmp/p4/run/clean --tmpfs /tmp/p4/dl/php "${A[@]}" --tmpfs /mnt/wslg --chdir /tmp/p4 "$@"
