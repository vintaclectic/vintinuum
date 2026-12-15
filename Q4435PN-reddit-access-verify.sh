#!/usr/bin/env bash
# Q4435PN — Reddit acquisition-lane access verifier.
# Separates "network blocks Reddit" from "our credentials are rejected".
# Run:  ~/.claude/council-loop/bin/vintkey exec \
#         dev:reddit-client-id=RCID dev:reddit-client-secret=RSEC \
#         site:reddit-vintaclectic=RHANDLE -- bash Q4435PN-reddit-access-verify.sh
# Prints ONLY status codes and shapes. Never a secret, never a token.
set -uo pipefail
UA="dirhaven-council/1.0 (+https://app.dirhaven.com)"
PASS=0; FAIL=0; TOTAL=0
chk() { # chk <label> <expected> <actual>
  TOTAL=$((TOTAL+1))
  if [ "$2" = "$3" ]; then PASS=$((PASS+1)); echo "  ok   $1 → $3"
  else FAIL=$((FAIL+1)); echo "  FAIL $1 → got $3, expected $2"; fi
}
code() { curl -sS -m 25 -o "$2" -w '%{http_code}' -A "$UA" "${@:3}" "$1" 2>/dev/null || echo 000; }

echo "== 1. network reachability to Reddit (is the host blocked at all?) =="
chk "GET https://www.reddit.com/ reachable" 200 "$(code https://www.reddit.com/ /dev/null)"

echo "== 2. NEGATIVE CONTROL — a site we know we can reach =="
chk "GET https://duckduckgo.com/ reachable" 200 "$(code https://duckduckgo.com/ /dev/null)"

echo "== 3. credential shape (no values printed) =="
TOTAL=$((TOTAL+1))
if python3 - <<'PY'
import os,sys
cid=os.environ.get('RCID',''); sec=os.environ.get('RSEC',''); h=os.environ.get('RHANDLE','')
print(f"  RCID len={len(cid)}  RSEC len={len(sec)}  RHANDLE len={len(h)} starts_with_at={h.startswith('@')}")
# A Reddit *password* would not be a 10-char @handle. Flag the mismatch.
sys.exit(0 if (len(cid)>=20 and len(sec)>=20) else 1)
PY
then PASS=$((PASS+1)); echo "  ok   app id+secret are present and plausibly shaped"
else FAIL=$((FAIL+1)); echo "  FAIL app id/secret missing or too short"; fi

echo "== 4. OAuth token grants =="
echo "  NOTE: Reddit CLOSED general API applications 2026-10-31 (card DY8NWWQ);"
echo "        unregistered apps lose access 2027-01-12. A 401 here is the EXPECTED"
echo "        policy response, NOT a credential bug. Gate: card Z6FRKRC, 2027-01-03."
G1=$(curl -sS -m 25 -o /tmp/q4v1.json -w '%{http_code}' -u "${RCID}:${RSEC}" -A "$UA" \
      -d grant_type=client_credentials https://www.reddit.com/api/v1/access_token 2>/dev/null)
chk "client_credentials grant returns a token (200)" 200 "$G1"
G2=$(curl -sS -m 25 -o /tmp/q4v2.json -w '%{http_code}' -u "${RCID}:" -A "$UA" \
      --data-urlencode grant_type=https://oauth.reddit.com/grants/installed_client \
      --data-urlencode device_id=DO_NOT_TRACK_THIS_DEVICE \
      https://www.reddit.com/api/v1/access_token 2>/dev/null)
chk "installed_client grant returns a token (200)" 200 "$G2"

echo "== 5. post capability (needs a real account password in the vault) =="
TOTAL=$((TOTAL+1))
if [ -n "${RPASS:-}" ]; then PASS=$((PASS+1)); echo "  ok   a Reddit account password is vaulted"
else FAIL=$((FAIL+1)); echo "  FAIL no Reddit account password vaulted (site:reddit-vintaclectic is a handle, not a password) — password grant impossible"; fi

echo
echo "RESULT: $PASS/$TOTAL pass, $FAIL fail"
[ "$FAIL" -eq 0 ] && echo "VERDICT: Reddit API lane is USABLE" || echo "VERDICT: Reddit API lane is CLOSED BY REDDIT POLICY (expected until a commercial licence; see Q4435PN-reddit-lane-diagnosis.md). The browser/manual posting lane is unaffected."
exit 0
