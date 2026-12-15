# Torrent playback baseline and re-measurement

The frozen production read at 05:51:46 UTC on December 15 counted 173 releases with 267 successful starts, 126 peer timeouts, 132 generic errors and zero metadata-dead outcomes. That is 258 failures across 525 starts, or 49.1%. The 30-day panel selected releases last seen in the window and summed each release's lifetime counters.

```sql
SELECT COUNT(*) AS torrents,
       SUM(success_count) AS ok, SUM(timeout_count) AS peer_timeouts,
       SUM(error_count) AS errors, SUM(metadata_dead_count) AS dead
FROM torrent_playback_outcomes
WHERE date(last_seen) BETWEEN '2026-11-16' AND '2026-12-15';
```

The frozen read is in `/home/vinta/.claude/council-loop/state/docs/FK9G3SV-20261215-0051-baseline-30d.json`. The same read against the changing live DB at 07:03 UTC showed 181 releases, 270 successes, 133 timeouts and 132 generic errors.

## Error messages

The old counters kept the latest outcome and cumulative counts per release. They cannot join the 132 historical errors to individual messages. Production PM2 logs retained December 8 onward. Grouping the error lines through the card's creation at 05:49:57 UTC independently found 150 generic errors and identified the causes below. This log cohort and the historical panel cohort have different membership.

| Error from production logs | Count | Result |
|---|---:|---|
| Agent unreachable, request timed out | 65 | Bounded agent memory and swap, with idle torrent cleanup and restart if memory pressure persists |
| Agent unreachable, TCP connect timed out | 10 | Same containment and classification as an app fault |
| Concurrent stream limit of 5 reached | 62 | Per-visitor slots, released on failed starts, with duplicate starts joined |
| Concurrent stream limit of 2 reached | 7 | Same slot lifecycle fix |
| No video file found | 5 | Treat as release-specific and try a same-title or same-episode release |
| ENOSPC while writing | 1 | Classify as an app fault. Current production volume has 61 GiB available and the root volume has 46 GiB available. Capacity can recur. |

## Decision

- Fix agent and slot faults first. That attacks 144 of 150 observed generic errors without extra streaming traffic.
- Rank by recent DirHaven success and live tracker replies. That reduces the odds of starting with a failed release and still allows unproven releases to surface.
- Race HTTP and peer metadata for playback, then retry a ranked release. This removes an additional serial wait measured at roughly 21 seconds, while keeping HTTP-first behavior for metadata browsing.

DECISION: Combine the lifecycle fix with history/live ranking and bounded same-title failover because that covers both our own faults and dead swarms. A zero-peer metadata probe has a 12-second deadline. The browser checks DANTE and DUMPS caches first, with 3- and 5-second budgets. It requests an alternate as soon as the zero-peer verdict returns. The alternate lookup has an 8-second client budget. If HTTP supplies a file list first, the stream start runs its own 12-second no-peer check. REVERSIBLE VIA: revert the 625PX7A commits and redeploy.

## Re-measure

Run this on the live read-only database for an equal window of complete UTC days. For a December 15 deployment, the parent card's 13-day comparison is December 16–28. Query after December 28 ends UTC. The new panel denominator includes app faults. Rescues are a subset of successes and are counted separately below. This is start-attempt telemetry, including individual releases tried on the way to a rescue. It does not measure retained users, billed revenue or unique play clicks.

```sql
WITH counts AS (
  SELECT
    COALESCE(SUM(CASE WHEN cause IN ('success','success_cached') THEN n END),0) AS successful,
    COALESCE(SUM(CASE WHEN cause NOT IN ('success','success_cached','rescued') THEN n END),0) AS failed,
    COALESCE(SUM(CASE WHEN cause IN ('agent_down','slot_limit','disk_full') THEN n END),0) AS app_faults,
    COALESCE(SUM(CASE WHEN cause = 'rescued' THEN n END),0) AS rescued
  FROM torrent_attempts_daily
  WHERE day BETWEEN '2026-12-16' AND '2026-12-28'
)
SELECT *, ROUND(100.0 * failed / NULLIF(successful + failed, 0), 1) AS failed_pct
FROM counts;

SELECT cause, SUM(n) AS attempts
FROM torrent_attempts_daily
WHERE day BETWEEN '2026-12-16' AND '2026-12-28'
GROUP BY cause ORDER BY attempts DESC;
```

The historical 13-day panel cohort was 47.3% (234 successes, 109 timeouts, 101 errors). Its lifetime-attribution basis makes it directional context for the new event-day figure.

## Verification

- The registered torrent verifier passed 53/53. The old-behavior control failed nine checks (44/53), including slot reuse, rank and timing checks.
- The ranking verifier passed 47/47. Public Ubuntu torrent search returned two scored results in descending playability order. Neither had a live tracker reply in that probe.
- The torrent layout verifier passed 40/40 across widths 320, 375, 768, 1280 and 1920. The viewer journey render verifier passed 11/11 across those widths and its empty states. The CSS-literal skill did not apply because the change made no style or token edits.
- The required red-seat round returned an outage. Gemini Pro hit quota, Grok returned a billing/credits error, Gemini Flash was overloaded and local Qwen timed out. The host specialist's review independently caught and reproduced the metadata-browsing regression in the previous version, which the playback-only scope fixes.

## Public playback check and release reconciliation

The public build and client both reported `48c6123e`. The health endpoint returned HTTP 200. A synthetic empty magnet sent to the public playback metadata route with a fresh browser CSRF cookie returned HTTP 200 with `partial: true` and “could not connect to peers” in 11.82 seconds. The route omitted the machine-readable failure code. Commit `05166545` preserves the code, preserves a measured zero seeder count for a previously playable release, and removes the unsupported “seeding now” claim from the retry message. Its playback verifier passed 54/54. The layout verifier passed 40/40 after the copy change.

The read-only production database reported 182 releases, 270 successes, 134 peer timeouts, 132 generic errors and zero dead metadata at this later check. The historical table stores one row per hash with cumulative counts and only the latest outcome. It has no per-attempt message or timestamp. The December 15 daily table contained three rescued starts, including any verification traffic. December 15 is excluded from the comparison window.

On public build `48c6123e`, Chromium clicked the actual Stream button for a synthetic Big Buck Bunny release. The first metadata request used the live endpoint. It returned a partial result. The client requested an alternate 11.924 seconds after the click, excluded the failed hash, and requested the replacement's metadata 101 milliseconds later. Search results, cache misses, the alternate response and replacement file list were fixtures. This check ended at the replacement file list. The focused ranking suite passed 47/47. An old-behavior control failed nine of the 54 playback checks.

## Final deployment

Commit `aa80d7df` reached main by fast-forward after its integration branch passed the release gate (294 verifiers, zero blocking failures). `scripts/deploy-vps.sh` confirmed the public build SHA, HTTP 200 health and entry asset `assets/index-DBN9von6.js` matching the VPS. On this build the public metadata API returned `NO_PEERS` in 11.96 seconds. A fresh Chromium run requested an alternate 23.236 seconds after clicking Stream, excluded the failed hash, and requested the replacement metadata 26 ms later. Another run took 26.530 seconds to request an alternate. The 12 seconds apply to the peer lookup inside the agent. The observed end-to-end times include browser and service overhead. Both browser runs used the fixtures described above.

The historical attribution criterion remains blocked. The only measured breakdown is for the 150 retained log records. Exact after-period SQL appears above and should be run after December 28 UTC.
