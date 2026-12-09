#!/usr/bin/env bash
# ════════════════════════════════════════════════════════════════════════════
#  provision-node.sh — the POSIX twin of provision-node.ps1.
#
#  Windows is the shipping target for Stage 3 (3T2PGT4), but the same contract
#  is implemented here so the runtime's tests and the clean-room harness can be
#  exercised on Linux too. Identical rule: SHA256 must match the pin or nothing
#  is extracted — it fails CLOSED.
#
#  usage: provision-node.sh <url> <sha256> <dest> <exe_rel>
# ════════════════════════════════════════════════════════════════════════════
set -euo pipefail
URL="$1"; SHA="$2"; DEST="$3"; EXE_REL="$4"
say() { echo "[provision-node] $*"; }

EXE="$DEST/$EXE_REL"
if [ -x "$EXE" ]; then say "already provisioned: $EXE"; exit 0; fi

mkdir -p "$DEST"
ARCHIVE="$DEST/$(basename "$URL")"

say "downloading $URL"
if ! curl -fsSL --max-time 600 "$URL" -o "$ARCHIVE"; then
  say "DOWNLOAD FAILED"; rm -f "$ARCHIVE"; exit 1
fi

say "verifying sha256"
ACTUAL="$(sha256sum "$ARCHIVE" | awk '{print $1}')"
if [ "$ACTUAL" != "$SHA" ]; then
  say "SHA256 MISMATCH — refusing to extract."
  say "  expected: $SHA"
  say "  actual:   $ACTUAL"
  rm -f "$ARCHIVE"; exit 1
fi
say "sha256 OK ($ACTUAL)"

say "extracting to $DEST"
case "$ARCHIVE" in
  *.tar.xz) tar -xJf "$ARCHIVE" -C "$DEST" ;;
  *.tar.gz) tar -xzf "$ARCHIVE" -C "$DEST" ;;
  *.zip)    unzip -q -o "$ARCHIVE" -d "$DEST" ;;
  *) say "unsupported archive type: $ARCHIVE"; exit 1 ;;
esac
rm -f "$ARCHIVE"

[ -x "$EXE" ] || { say "extracted but $EXE is missing"; exit 1; }
say "provisioned node $("$EXE" --version) at $EXE"
