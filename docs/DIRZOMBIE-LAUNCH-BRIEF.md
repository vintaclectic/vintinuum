# DirZombie Launch Brief

Task `QB3H9BC`: full mockup plus ready-to-go launch list for a GTA RP zombie server.

## Current Deliverables

- Visual mockup: `docs/dirzombie-launch-mockup.html`
- This build brief: `docs/DIRZOMBIE-LAUNCH-BRIEF.md`
- Chosen specialist: `necrovance`

## Product Direction

DirZombie should feel like a live outbreak operations room, not a generic RP community. The first screen should sell the fantasy through survival systems and command surfaces: infection map, breach alerts, faction pressure, character control panel, and clear join status.

Core promise: GTA RP with permanent scarcity, seasonal infection pressure, human faction drama, and staff-run moments that create clips.

## Logo System

Primary logo: `DZ` monogram inside a rotated quarantine diamond. Use it for Discord, server list, loading screen, UCP header, and merch.

Secondary logo ideas:

- Bitten street sign wordmark: `DIRZOMBIE` as a road sign with missing corners.
- Biohazard crown: founder/staff/admin emblem.
- Infection stamp: circular `CLEARED / INFECTED / QUARANTINED` variants for whitelist status.
- Server-list icon: simple high-contrast 96x96 PNG with DZ mark, no tiny text.

Asset list to produce after domain/name lock:

- `logo-primary.svg`
- `logo-primary.png` at 512, 256, 128
- `server-icon.png` at 96x96
- `discord-icon.png` at 512x512
- `banner-discord.png` at 960x540
- `loading-screen-bg.webp` at 1920x1080
- `ucp-favicon.svg`

## Server Concept

Season 1 is an 8-week outbreak premiere. Season 2 and later can expand to 10 weeks after the loop is proven.

Gameplay pillars:

- Scarcity economy: food, ammo, medicine, fuel, and parts matter.
- Infection pressure: bite state creates social risk, medical RP, quarantine, black market cures.
- Faction routes: police remnants, medics, military deserters, mechanics, smugglers, and cults all need each other.
- Horde events: scheduled high-pop events around convoy lanes, hospitals, labs, and evacuation zones.
- Clip fuel: weekly named events with clear TikTok/Shorts titles.

Launch zones:

- Pillbox or Sandy Shores Medical: spawn triage, first permits, cure rumor board.
- Mirror Park: blackout neighborhood and stealth looting.
- Humane Labs: late-season breach and rare cure crafting.
- Paleto: evacuation endpoint and wipe-finale scene.
- Grapeseed/Sandy highways: convoy ambush routes.

## Hubs, DNS, Ports, UDP

Recommended topology:

| Host | Purpose | Exposure |
|---|---|---|
| `play.dirzombie.com` | Main FXServer endpoint | DNS-only / grey-cloud |
| `join.dirzombie.com` | HTTPS join/connect proxy and cached resources | Cloudflare proxied |
| `ucp.dirzombie.com` | User control panel: account, character, whitelist, donations, rules | Cloudflare proxied |
| `api.dirzombie.com` | UCP API and webhooks | Cloudflare proxied |
| `status.dirzombie.com` | Public status page | Cloudflare proxied |
| `admin.dirzombie.com` | txAdmin/staff tools | Private only, VPN or Cloudflare Access |
| `cdn.dirzombie.com` | Images, loading assets, web resources | Cloudflare proxied |

Port plan:

| Port | Protocol | Use | Public? |
|---|---|---|---|
| `30120` | TCP + UDP | FiveM/FXServer game endpoint | Yes, `play` only |
| `443` | TCP | UCP, join proxy, status, API, CDN | Yes, Cloudflare proxied |
| `80` | TCP | ACME redirect only | Yes, redirect to 443 |
| `40120` | TCP | txAdmin | No, private/VPN only |
| `3306` | TCP | MariaDB/MySQL | No, localhost/private network only |
| `6379` | TCP | Redis/cache/queues | No, localhost/private network only |

Important network decision already verified: Cloudflare Spectrum can proxy arbitrary UDP only on Enterprise, so the game endpoint should not be orange-clouded on a budget launch. Keep `play.dirzombie.com` DNS-only and rely on a game-focused host with provider DDoS.

## Hosting Plan

Recommended starting architecture:

- One high-clock dedicated/VPS game box with provider-level game DDoS protection.
- One small web/UCP box or container stack for UCP, API, status, and admin reverse proxy.
- Cloudflare for DNS, HTTPS, UCP/API/status/CDN protection, but not the raw game UDP endpoint.
- Nightly database dumps plus resource backup to object storage or another server.

Game host requirements:

- Strong single-core performance.
- NVMe storage.
- Provider DDoS with game firewall support.
- Linux unless a specific asset stack requires Windows.
- Snapshot/backup path before every resource or schema change.

The earlier task decision picked high-clock dedicated/VPS over managed host or self-host because migration remains reversible: resources, configs, and SQL dumps can move by `scp` plus DNS changes.

## UCP Scope

Launch UCP should include:

- Steam/Discord login.
- Whitelist application and approval state.
- Character roster and death/infection status.
- Rules acknowledgement.
- Ban/appeal link.
- Donation/shop status only after Vinta approves the money/legal posture.
- Staff dashboard: applications, punishments, notes, character lookup, server status.

Do not expose txAdmin directly. Treat txAdmin as staff infrastructure, not a player-facing UCP.

## Launch Checklist

1. Buy domain after Vinta chooses `.com`, `.gg`, or both.
2. Create Cloudflare zone.
3. Provision game host with DDoS and Ubuntu LTS.
4. Bind FXServer on `30120` TCP/UDP.
5. Lock txAdmin to private/VPN access.
6. Create `server.cfg` with `endpoint_add_udp` and `endpoint_add_tcp`.
7. Configure `sv_hostname`, `sv_projectName`, `sv_projectDesc`, and 96x96 server icon.
8. Stand up UCP/API/status on HTTPS behind Cloudflare.
9. Add backup scripts for resources and database.
10. Create Discord: announcements, rules, whitelist, bug reports, clips, factions, staff logs.
11. Build Season 1 content board: Week 1 founder wave, Week 3 outbreak escalation, Week 5 lab breach, Week 8 evacuation finale.
12. Soft launch with 32-48 slots before paid slot expansion.
13. Load test with staff and founders.
14. Publish trailer, server list copy, and Discord invite.

## Reserved Decisions For Vinta

These are real-money decisions, so this task should remain `needs-human` until answered.

RECOMMENDED: choose `.com` if only buying one domain. It is broader and easier to remember outside gamer circles. Alternative: `.gg` is more gaming-native but slightly narrower. Best if budget allows: buy both and redirect one.

RECOMMENDED: Element Club Argentum only when launch needs more than 48 slots. Cfx.re docs state OneSync is free up to 48 slots and points above that to Element Club Argentum.

RECOMMENDED: pick an anticheat after deciding whether DirZombie wants budget launch, aggressive paid protection, or custom moderation-first enforcement. This changes monthly spend and player friction.

Exact ask to answer:

> Approve the DirZombie purchase path: domain (`.com`, `.gg`, or both), Element Club timing (`stay <=48` or buy Argentum for 64+), and anticheat vendor/budget.

## Sources Checked On 2026-08-25

- Cfx.re OneSync docs: OneSync is free up to 48 slots; higher slot counts point to Element Club Argentum. https://docs.fivem.net/docs/scripting-reference/onesync/
- Cfx.re proxy setup: connect proxy can use HTTPS/443, while raw server endpoint needs TCP/UDP proxying on matching ports. https://docs.fivem.net/docs/server-manual/proxy-setup/
- Cfx.re server issues: direct connect testing uses `connect IP:Port` and checks `info.json` on the public port. https://docs.fivem.net/docs/support/server-issues/
- Cloudflare Spectrum docs: custom TCP/UDP Spectrum applications require Enterprise/add-on; UDP is not available on Free/Pro/Business. https://developers.cloudflare.com/spectrum/protocols-per-plan/
- OVHcloud game firewall docs: Game dedicated servers include game-focused DDoS firewall capabilities. https://github.com/ovh/docs/blob/develop/pages/bare_metal_cloud/dedicated_servers/firewall_game_ddos/guide.en-ie.md
