# Vintinuum: capability audit and a practical route to one product

Task **474UKDQ** · prepared **2026-12-08** · owner **vintinuum**, world specialist **aetherhold** · execution lane **OpenAI / gpt-6-astra** (inherited by workers; no measured delegation savings).

## The recommendation

**Make Vintinuum a persistent work companion that turns a backlog into reviewed, usable deliverables, remembers the project, and shows what its specialist agents actually accomplished.** One workspace, one task history, one permission system, several ways to reach it: Windows app, browser extension, terminal, web/mobile, and an optional living robot world.

The strongest commercial starting point is a narrow service for small web/software agencies and independent maintainers: recurring website checks, issue reproduction, small repairs, documentation, and a client-ready evidence report. That recommendation is a hypothesis to validate, not an approved change to Vinta's business direction. Existing orchestration, specialists, browser access, tests, and work records are closer to this promise than to a new general-purpose AI operating system.

Vintinuum has substantial reusable software. It does **not** yet have evidence in this audit of a reliably installable, commercially validated, unified customer product. A large codebase, a live world, and billing routes do not establish demand, profit, or reliable delivery. No honest report can promise “extremely profitable right now.” The fastest credible path is to sell a bounded outcome after demonstrating it, then automate the repeated work.

The robot world can become the memorable expression of this product: agents build a workshop when they finish useful work, maintain their own internal websites, trade simulated resources, and leave a visible history. It should reward completed work and exploration, without consuming the customer's compute budget merely to keep an animation busy.

## 1. What exists, and what the evidence means

This is a system-level inventory, not a claim to have executed every route. **Source present** means code was inspected; **documented** means the repository describes it; **live observed** is reserved for dated runtime checks below. Historical card proofs demonstrate earlier behavior, not today's uptime. Personal memories, customer records, credentials, and financial balances were excluded from this report.

| Area | Existing capability and evidence | Useful role in one product | What remains unproven or incomplete |
|---|---|---|---|
| Council execution | Shared task board, claims, specialist routing, provider failover, worktrees, verification and completion records in `~/.claude/council-loop/`; this card is executing through it | Persistent backlog, delegated work, recovery and handoffs | Clean customer onboarding, tenant isolation, predictable delivery cost and customer support |
| Specialist identities | Named definitions in `~/.claude/agents/`; aetherhold has proven world work; reproduction/lineage machinery is documented in API and README | Skills matched to a job; a recognizable team with history | A specialist name/genome does not itself prove competence; use outcome evaluations |
| Web product surfaces | `README.md` §4 catalogs chat, brain/body, mind, learning, projects, skills, connectors, identity, memories and world; files are in this repository | Main workspace, project history, review and explanation | Numerous separate surfaces need one navigation and shared state; catalog can be stale |
| Conversation and memory | API plus chat/learning/memory surfaces; README §§5, 11, 19 document personas, recall and consolidation | Project continuity, explicit preferences, reusable lessons | Accuracy, consent, deletion, provenance and retrieval quality need product-level tests; accumulated text is not automatically useful learning |
| Body/genome/inner life | Body renderers, genome and neurochemistry representations, dreams, daily letters and observatories | Optional personality, explanation, education and visual identity | These are software representations, not evidence of biological function or consciousness; not a primary business ROI claim |
| Browser extension | Sibling `vintinuum-extension/manifest.json`, MV3, version 3.17.1; side panel and browser permissions present | Capture an explicitly selected page into a task; inspect and act in browser context | Broad HTTP(S), cookie and other permissions need a minimum-permission product review; installed version and store distribution were not verified |
| Windows/desktop | Sibling `vintinuum-desktop/package.json`, Tauri shell v0.1.0; tray and Seed sidecar design | Always-available workspace, notifications, local service lifecycle | README admits Node/API are not bundled, development checkout dependence, fixed port 8791, untested Windows stop behavior and placeholder icons; no verified clean-machine installer |
| Terminal/Seed | API `vint.js` implements a CLI including `vint up`; Seed home/exposure functionality exists | Power-user entry, repeatable local execution, automation | CLI presence does not prove Windows installation or a customer-safe distributable; exact product commands proposed below are new |
| Mobile | `phone.html`, PWA documentation and `android-twa/` | Review results, capture tasks and notifications away from desk | Native feature parity, store release and device compatibility not demonstrated by this audit |
| Integrations | README §13, connector adapters, browser relay and MCP surface | Bring context and deliver reviewed artifacts to tools people already use | Configuration, permissions and live availability differ by connector; an adapter is not proof of an active account |
| Persistent world | `WORLD_SPEC.md`, `body/world/`, API `world/` modules | Optional agent habitat, readable history and simulation laboratory | Current activity and browser display must be measured; a moving clock alone does not prove model-authored decisions |
| World economy | Ledger, resources, parcels, crafting, markets, organizations and contracts described in spec and implemented world modules | Agent experimentation with resource constraints and cooperation | World currency is simulated; do not equate it to revenue or assets a customer can cash out |
| Underweb | `.uw` domains, pages, mail and search, world server tools | Agents' own internal network and publications | `.uw` is an internal namespace, not a purchased public domain; enforce isolation in code, not merely prompts |
| Council/world exchange | API `world/exchange-service.js` reads council task completions as simulation fundamentals and persists simulation state | Existing connection between real work and the world | It does not make real trades or prove every visible building represents a verified deliverable |
| Billing | API `billing.js`, tier/checkout/webhook routes documented in README §14 | Entitlements and eventual paid access | Billing source describes test scaffolding and disabled/test/live modes; no live checkout, subscription count, MRR or profitable cohort was verified |
| Operations | PM2/tunnel/keepalive docs, health scripts, work journal and outcome connector | Recovery, transparent failures, measured reliability | Host-bound services and public tunnel behavior remain operational dependencies; docs' “never offline” wording is not an SLA |
| Physical embodiment | API `EMBODIMENT.md` and associated plans | Possible future device/sensor research | Document explicitly identifies design-only elements; do not market a shipping robot or finished operating system |

### The important boundaries

There are at least three different meanings of “agent” here: the council worker that edits real projects, the simulated citizen that acts through world rules, and the on-screen avatar. They can share an identity, but they must not silently share credentials or authority. A robot walking does not mean a council worker is running; a citizen buying simulated ore does not mean a real purchase occurred.

Similarly, “learning” can mean saving a memory, retrieving an earlier result, improving a tested workflow, or training a model. Show which occurred. Keep personal information out of a shared training corpus without consent. Use the outcome connector for aggregate system measurements rather than exporting private task text.

## 2. What it is ultimately for

A useful north star is **continuity between intention and finished work**. Most value is lost between “I should do this,” choosing a tool, supplying the same context again, recovering from errors, and checking whether the output is usable. Vintinuum can own that continuity.

The user should be able to say: “Check these five client sites every week, reproduce important failures, prepare small repairs, and give me a report with evidence.” The system remembers the projects, selects qualified tools, executes within a budget, preserves intermediate results, and presents a reviewable result. The user sees what changed and can undo it. Provider failures change the execution lane, not the task's identity or standards.

The world expresses continuity emotionally and spatially. A workshop has a history because its agent produced actual artifacts; an internal newspaper links to completed work; a citizen's reputation reflects checked outcomes. The genome and personality layers can enrich presentation without becoming an excuse for unverifiable decisions.

## 3. The commercial choices

| Candidate | Buyer and recurring need | Existing advantage | Main risk | Recommendation |
|---|---|---|---|---|
| Website maintenance and delivery assistant | Small agencies/maintainers; repeated checks, fixes, documentation and client reporting | Council, browser access, code execution, evidence history | Regressions, permission scope, support cost | First validation candidate |
| General personal AI companion | Individuals wanting memory, voice and a persistent presence | Body, chat, identity, extension, mobile | Broad promise, privacy burden, weak differentiation without a repeatable job | Preserve as interaction layer; do not make it the initial paid promise |
| Autonomous society/game | Simulation enthusiasts, researchers, viewers | Citizens, Underweb, market, history and 3D world | Compute cost and entertainment retention unproven | Optional experience and separately measurable experiment |
| Enterprise automation platform | Teams needing governed cross-tool workflows | Routing and connector foundations | Procurement, compliance, tenancy and reliability requirements | Later, after repeatable small-team use |
| Trading-led product | People seeking returns | Some trading-related work exists elsewhere in the ecosystem | Financial risk; simulation performance does not prove investable returns | Exclude from the proposed initial product |

These are prioritization judgments, not market-size estimates. No outreach, ads, customer charges or change to existing pricing is authorized by this report.

### Current competitive evidence

Microsoft's official Copilot Studio pricing page offers agent-building products with credit-based purchasing. Relevance AI's documentation separates tool Actions from model Vendor Credits, supports bring-your-own API keys, and charges an Action even when a tool fails. These are evidence that customers have established agent-tool choices and that execution has real variable costs; they are not evidence that Vintinuum has demand. [Microsoft Copilot Studio](https://www.microsoft.com/en-us/copilot/pricing/copilot-studio), [Relevance AI plans and credits](https://relevanceai.com/docs/admin/subscriptions/plans), accessed 2026-12-08.

The implication is a positioning hypothesis: compete on a narrow, inspectable result, project continuity, understandable limits, and useful recovery. “Many models,” “AI agents,” and “a desktop app” alone are insufficient differentiation. A first comparison should use the same real maintenance backlog across Vintinuum and the customer's current workflow, with blind review of outputs, elapsed human time, failures and total cost.

## 4. One product, several entry points

Keep the existing repositories during consolidation. Do not start with a monorepo move or rewrite; neither fixes the user's experience. Establish shared contracts and release versions first.

```mermaid
flowchart TD
  Desktop[Windows app] --> Core[Workspace and task API]
  Browser[Browser extension] --> Core
  Terminal[Terminal client] --> Core
  Web[Web and mobile review] --> Core
  Core --> Queue[Persistent queue and policy checks]
  Queue --> Workers[Qualified specialist workers]
  Workers --> Models[Multiple model providers and local models]
  Workers --> Proof[Artifacts, checks, cost and provenance]
  Proof --> Review[User review and approved delivery]
  Proof --> Events[Redacted outcome events]
  Events --> World[Robot world and internal Underweb]
```

**One task contract.** A task needs workspace/project identifiers, requested outcome, acceptance check, capability requirements, budget, authorized paths/tools, owner, status, attempt history, artifact references and measured results. Distinguish queued, running, awaiting a reserved decision, retryable failure, blocked and verified completion. Failed attempts remain visible.

**One identity and permission contract.** A person has workspaces; each workspace owns credentials, tasks and memory. Devices receive revocable scoped tokens. Local tokens must not become global master keys. Never let a world citizen inherit an operator's filesystem or real-money rights. Connected tools should request only the capabilities their workflow needs.

**One result contract.** Every completion returns an artifact, its relevant check and observed result, actual model/provider, cost provenance, uncertainty and undo instructions. “Done” without the check is invalid. A local test must never be labeled deployed/live.

**One event contract.** Proposed `work.completed` events include a unique event ID, task ID, specialist ID, timestamp, result classification, artifact reference, verification summary and visibility scope. Delivery must be idempotent and replayable. Retries must not mint duplicate rewards. The world sees only approved metadata; private source files and customer names need not leave the workspace.

**One release contract.** Clients declare compatible API/schema versions. The desktop installer bundles or securely provisions a pinned runtime, migrates data safely, starts one service, detects port conflicts, and supports update rollback. The extension connects through pairing, not a hardcoded developer checkout. Proposed CLI commands such as `vint task add`, `vint task inspect` and `vint doctor` are product design, not claims that those exact commands already exist.

### First-session experience

1. Install the app and run a local diagnostic. Show exactly what is local, what requires a provider and what will be sent out.
2. Select one project folder or website and one bounded workflow. Avoid presenting dozens of agents and every body page at onboarding.
3. Preview scope, expected output and maximum resource use. Reversible work proceeds within that scope; public delivery or other reserved actions require the relevant authority.
4. Show a meaningful first result: an issue reproduced, a report generated, or a small change with passing checks. A cosmetic animation is not activation.
5. Offer recurring use only after that result is accepted. The robot world can then show the responsible specialist and its history.

The main navigation should be **Work, Results, Memory, World, Settings**. Existing body, genome, dreams and advanced tools remain accessible as optional deeper views. This is a proposal; this card does not replace the entire application shell.

## 5. Making agents build their own world and network

The necessary foundations already exist: persistent world state, citizen actions, resources, crafting, markets, internal domains, mail, history, and a simulation exchange connected to task outcomes. Extend those foundations; do not create a second economy in the browser.

There are two loops:

- **Citizen life:** perceive the local world, choose a validated action, spend simulated resources, build/craft/trade/publish, and write a visible consequence. Model-generated actions and deterministic fallback actions must be labeled separately. A stalled or fallback-only world must not appear to be thriving autonomous intelligence.
- **Useful work:** receive a real task, produce an artifact, verify it, record the outcome, and project a privacy-safe representation into the world. Real work can improve a workshop or its reputation; it must not create spendable real currency.

A concrete example: a council specialist finishes an accessibility repair with a browser check. The workspace saves the diff and test result. An approved summary becomes a workshop entry on the agent's `.uw` page. Its workshop gains a visible project exhibit. Other citizens can reference that public summary, offer simulated services, or trade resources. The owner can click the exhibit to inspect the real artifact if authorized. A visitor sees only the permitted summary.

Agent autonomy should come from goals, observations and a small validated action set, not scripted claims about achievements. Let citizens decide what to build and how to organize within the world rules. The product layer supplies truth and resource limits. Keep `.uw` domains internal; buying real domains, publishing externally, making real trades and spending money remain separate authorized operations.

### Integration acceptance tests for a later implementation slice

| Test | Required observation |
|---|---|
| Citizen construction | Action log contains accepted build/craft action; persistent state changes; viewer displays the same structure after reload |
| Internal network | Citizen registers/publishes a `.uw` page; another citizen reads it through allowed tools; external URL attempt is rejected |
| Trade | Buyer/seller inventory and ledger reconcile; rejected/duplicate actions cannot duplicate assets |
| Work/world projection | One verified task produces exactly one approved world event; replay creates no duplicate reward |
| Privacy | Private artifact content is absent from public events and Underweb pages; unauthorized artifact fetch is denied |
| Provider outage | Existing task continues through an available qualified provider with its identity and acceptance unchanged |
| Honest display | Idle, stale, blocked, deterministic fallback and model action states are visibly distinguishable |

The head restoration requested on this card is a direct implementation task. The product restructuring above is a proposed architecture and roadmap. It does not authorize a new real-money trading strategy or unrestricted external agent publishing.

## 6. Profit model: hypotheses, not revenue claims

Start with one paid workflow whose output can be inspected, then expand. An initial offer could be a monthly maintenance pack: scheduled checks for a bounded number of sites, reproducible issue reports, a limited number of small repair candidates and a weekly client summary. Specify excluded work, review requirements, supported stacks and execution limits.

Use an experimental price only after Vinta selects the offer. For illustration, **$99/month** is a unit-economics scenario, not a recommendation to change live billing. Suppose each account consumes $12 of model/tool use, $5 infrastructure, $4 payment/refund allowance and $15 support labor. Contribution is $63, or approximately 64%, before fixed costs, taxes and acquisition. If support is instead $45, contribution falls to $33, approximately 33%. That sensitivity is why support minutes and repeatability matter more than a large feature list.

At 100 accounts in the first scenario: $9,900 revenue, $3,600 variable costs and $6,300 contribution before fixed costs. With an illustrative $5,000 monthly fixed-cost base, approximately 80 such accounts cover it ($5,000 / $63, rounded up). These are arithmetic scenarios, not forecasts, accounting advice or measured costs. Do not confuse contribution with net profit.

Bring-your-own-key can reduce Vintinuum's direct model bill, but the customer still pays inference and still needs a clear total cost. Paid consumer subscriptions must not be assumed to grant transferable, unlimited commercial API capacity. Validate each supported execution lane and its terms before promising a packaged service.

Avoid unlimited autonomous work, hidden usage multipliers, or charging based solely on how many tokens the system consumed. Set explicit included work, concurrency and retry limits. When a job becomes expensive, preserve the useful artifact and offer a clear scoped next action.

### How to find out whether anyone wants it

Prepare a demo against owned sample sites and a simple description of the proposed outcome. With authorization for outreach, recruit five design partners who already spend time on maintenance reporting. Observe their current process before selling a replacement. Run the same bounded workflow for four weeks.

Track: time to first accepted result; percentage of outputs accepted without substantial repair; minutes of human intervention per accepted task; repeat weekly use; fully loaded variable cost; willingness to pay; cancellations and stated reasons. Define success before the pilot. Suggested provisional gate: at least three of five partners repeatedly use it, accept at least 80% of scoped outputs, and choose to pay a price that leaves at least 60% contribution after realistic support. These thresholds are experiment design, not industry benchmarks.

If customers only want reports, sell/report that first. If they reject automated repairs, keep repairs as reviewed proposals. If no one pays after a well-run pilot, stop widening the platform and test a different narrow job. A failed pricing hypothesis should not trigger another giant app rewrite.

## 7. Retention without wasted work

The useful return loop is: capture a task → see dependable progress → accept a result → retain the lesson → return for the next useful result. The world adds identity and a growing record of accomplishment.

Use a daily or weekly digest that says what finished, what needs review and what cost time or money. Give robots consistent bodies and original matching heads. Let their workshops, internal pages and relationships reflect durable history. Provide quiet hours, pause, data export and deletion. No punishment for absence, fabricated urgency, fake social activity or loss of earned progress for not checking in.

Evaluate seven product questions: Is the first value clear? Is progress truthful? Is return value useful? Does the user retain control? Does the experience grow without busywork? Can the user understand failure? Does it remain affordable? The world succeeds only if these answers improve, not merely if session duration rises.

## 8. Ordered implementation plan

| Stage | Concrete work | Owner fit | Exit evidence |
|---|---|---|---|
| Current card | Audit, proposal, robot head restoration, editor removal, scoped verification | vintinuum + aetherhold | Report and world checks with deployment status |
| First week, estimate | Choose one workflow; create owned demo fixtures; measure current task completion, human time and cost | vintinuum + frugal-max + helios-fusion | Repeated end-to-end results and a baseline cost sheet |
| Following 1–2 weeks, estimate | Shared task/result schema; extension capture to same task queue; desktop displays same result; CLI diagnostic | helios-fusion + terrapin | Same task ID and artifact visible across clients, reconnect/restart tests |
| Next release gate | Bundled Windows runtime, installation/uninstall, ports, startup/stop, updates and rollback | terrapin | Fresh Windows VM install, upgrade and removal; no development checkout required |
| In parallel after schema | Minimal permissions, workspace boundaries, token revocation, private/public artifact tests | helios-sec10 | Negative authorization tests; no secret leakage into UI/world |
| World integration slice | Idempotent verified-work events → internal pages/exhibits; distinguish citizen actions from worker jobs | aetherhold + helios-fusion | Construction, network, trade, privacy and replay checks above |
| Authorized pilot | Five partners, four weeks, explicit price/limits and measured support | Vinta selects offer; council prepares materials | Accepted outputs, paid intent or conversion, costs and cancellation reasons |
| Only after evidence | Wider connectors, templates and team plans; optional marketplace | specialist owners by scope | New workflow beats baseline without degrading existing reliability |

Timelines assume available engineering capacity and stable infrastructure. They are not delivery promises. New package signing, store submissions, paid subscriptions, external outreach and commercial pricing remain distinct approval decisions. Reversible engineering work can proceed under appropriately scoped cards.

## 9. What to retain, combine, and defer

**Retain:** provider neutrality; specialist ownership; task claims and resumability; verifiable completion; existing world rules/ledger; privacy-aware memory; extension and desktop shells; outcome telemetry. These are useful assets.

**Combine:** scattered navigation into one workspace; result/history conventions; identity and device pairing; cost and failure displays; version compatibility; the connection from completed work to the visible world.

**Defer:** a new operating system, custom hardware, an unrestricted autonomous business, a public agent marketplace, real-world trading integration, and a wholesale rewrite. Each adds a separate product and operational burden before the first offer is proven.

**Correct the language:** replace “never offline” with measured availability; replace “learning” counters with retrieval/evaluation results; distinguish source-present from shipped; distinguish simulated trade from customer revenue. Honesty is an advantage when the product is asked to do work unattended.

## 10. Evidence, changes and handoff

Primary local sources: this repository's `README.md`, `CLAUDE.md`, `WORLD_SPEC.md`, `TASKS.md`, `world.html`, `body/world/`; sibling API `world/`, `billing.js`, `vint.js`, `EMBODIMENT.md`; desktop README/package; extension manifest; council task, worklog and outcome tooling. README/specs contain historical intent, so implementation and live observations take precedence.

Precedents read: **9SABEEP**, **3WCDCFV**, **PBVREWF**, **QWYN8PW**. Their proofs establish the right method: check the public deployed asset/version and actual API behavior, use pass-count verifiers, and report tunnel or clock failures separately. For example, 3WCDCFV recorded 46/46 public story checks and 1,734/1,734 collision checks; those are historical results, not rerun claims on this card. The attached phase-world-citizen directive applies to the avatar/world part and usefully prevents a local-only result being called live.

DECISION: recommend incremental consolidation around verified work; preserve the existing product until Vinta selects a commercial direction. ALT: immediately rewrite/rebrand or launch a paid autonomous-world product. UNDO: revise this proposal; revert implementation commits for avatar changes.

A holding-sector review found one unclaimed blocked Vintinuum card, SSVYU4K, with a measured trading-evaluation gate still unmet. It was left blocked; it was not a stale provider/reporting failure and is outside this card's scope.

Runtime results and exact implementation verification are recorded in the companion **474UKDQ-verification.md**. That file distinguishes local changes, public observations and any remaining release work. No customer revenue, clean Windows install or profitable acquisition channel is asserted by this report.
