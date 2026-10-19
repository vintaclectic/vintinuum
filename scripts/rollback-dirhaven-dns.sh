#!/bin/bash
# Quick rollback for DirHaven DNS changes
# Usage: ./rollback-dirhaven-dns.sh <path-to-rollback-json>

if [ -z "$1" ]; then
  echo "Usage: $0 <rollback-json-file>"
  echo ""
  echo "Rollback files are in: /tmp/dirhaven-dns-fix-*.json"
  ls -t /tmp/dirhaven-dns-fix-*.json 2>/dev/null | head -3
  exit 1
fi

node /home/vinta/.council-worktrees/Vintinuum-seat-7/scripts/fix-dirhaven-dns.js --rollback "$1"
