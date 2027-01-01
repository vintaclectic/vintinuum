'use strict';
// The 4-week loop for up to 5 partners: sign up, weekly check, report, draft message, answers, verdict.
// It reads websites and writes files. It cannot send a message or take money: there is no code here for either.
const fs = require('fs'), os = require('os'), path = require('path');
const { readChecks, buildModel } = require('../../client-report/lib/model');
const { render } = require('../../client-report/lib/render');
const { toReportInput } = require('../../site-check/report-input');
const { siteUrl, email: goodEmail } = require('../../website-check/lib/intake');
const { version } = require('../../website-check/lib/agreement');
const { OPTIONS } = require('../../lib/contribution');
const tracker = require('../../tracking-instrument'), billing = require('../../billing-harness');
const { fill } = require('./messages');

const OWNED = path.resolve(__dirname, '../../site-check/sites.owned.json');
const DEFAULT_DIR = path.join(os.homedir(), '.vintinuum', 'website-check', 'trial'); // never in a repo: this one is public
const DAY = 864e5, WEEKS = 4, MAX = 5;
const bare = h => h.replace(/^www\./, '');

class Trial {
  /** check(site) -> site-check/1 result. write(sites) -> { recs, meter }. now() -> ms. */
  constructor({ dir = process.env.PILOT_TRIAL_DIR || DEFAULT_DIR, check, write, now = Date.now, log = () => {}, sample = '', owned = OWNED } = {}) {
    Object.assign(this, { dir, check, write, now, log, sample });
    this.owned = JSON.parse(fs.readFileSync(owned, 'utf8')).sites;
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  get file() { return path.join(this.dir, 'trial.json'); }
  load() { try { return JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; return { schema: 'website-check-trial/1', go: null, partners: {} }; } }
  /** Reads, changes and saves in one step, so answers typed in during a long check are not lost. */
  change(fn) { const s = this.load(), out = fn(s), tmp = `${this.file}.${process.pid}.tmp`; fs.writeFileSync(tmp, JSON.stringify(s, null, 2) + '\n', { mode: 0o600 }); fs.renameSync(tmp, this.file); return out; }
  /** The tracker and the billing record live next to the trial they belong to. */
  kept(fn) { const was = process.env.PILOT_STATE_DIR; process.env.PILOT_STATE_DIR = this.dir; try { return fn(); } finally { if (was === undefined) delete process.env.PILOT_STATE_DIR; else process.env.PILOT_STATE_DIR = was; } }
  partner(s, id) { const p = s.partners[id]; if (!p) throw new Error(`no partner ${id}`); return p; }
  iso(t = this.now()) { return new Date(t).toISOString(); }

  // Until Vinta's yes is on record, only Vinta's own sites can be signed up or checked.
  go({ words, name, decidedOn }) {
    if (!words || !name || !decidedOn) throw new Error('go needs --words (Vinta\'s answer, copied exactly), --name (who signs the messages) and --on (the date)');
    return this.change(s => { if (s.go) throw new Error('go is already on record'); return (s.go = { words, name, decidedOn, recordedAt: this.iso() }); });
  }
  site(raw) {
    const url = siteUrl(raw); if (!url) throw new Error(`not a public website address: ${raw}`);
    const own = this.owned.find(o => siteUrl(o.start) === url);
    if (own) return own;
    const u = new URL(url), twin = u.hostname.startsWith('www.') ? bare(u.hostname) : `www.${u.hostname}`;
    // A folder address limits the check to that folder: other people may own the rest of the host.
    const folder = u.pathname.slice(0, u.pathname.lastIndexOf('/') + 1), last = u.pathname.slice(folder.length);
    if (last && !last.includes('.')) throw new Error(`${url} is unclear. End it with / to check only that folder, or give the front page of the site.`);
    const prefix = folder !== '/' ? { prefix: folder } : {};
    return { id: bare(u.hostname + u.pathname).replace(/[^a-z0-9]+/gi, '-').replace(/-+$/, '').toLowerCase(), name: bare(u.hostname), start: url, scope: [{ host: u.hostname, ...prefix }, { host: twin, ...prefix }] };
  }
  // Asked at sign-up and again before every visit, against the list in the repo and not the partner's file.
  mayVisit(site, s) { const own = this.owned.some(o => o.start === site.start && JSON.stringify(o.scope) === JSON.stringify(site.scope)); if (!own && !s.go) throw new Error(`${site.start} is not one of Vinta's own sites, and Vinta's go is not on record`); }

  /** request: a row from the intake form, or the same fields typed in from a signed agreement. */
  enroll({ request, option, sites, start, signed = false, contact = '', stack = '' }) {
    const plan = OPTIONS[option];
    if (!plan || plan.approved === 'deferred') throw new Error('option must be A or B. Option C is not part of the trial.');
    if (!request || !request.business || !goodEmail(request.email)) throw new Error('a business name and a contact email are needed');
    if (signed !== true) throw new Error('the signed agreement is missing. A tick on the form is a request, not a signature.');
    if (!request.consent || request.consent.given !== true) throw new Error('no agreement on record for this partner');
    if (request.consent.agreement !== version()) throw new Error('they agreed to an older text of the partner agreement. Ask them to read and accept the current one.');
    const begin = Date.parse(`${start}T00:00:00Z`);
    if (!/^\d{4}-\d\d-\d\d$/.test(start || '') || Number.isNaN(begin)) throw new Error('start must be a date like 2027-01-11');
    const list = (sites && sites.length ? sites : [request.site]).map(x => this.site(x));
    if (list.length > plan.sites) throw new Error(`Option ${option} covers up to ${plan.sites} site${plan.sites > 1 ? 's' : ''}; got ${list.length}`);
    if (new Set(list.map(x => x.id)).size !== list.length) throw new Error('the same site is listed twice');
    return this.change(s => {
      list.forEach(x => this.mayVisit(x, s));
      const all = Object.values(s.partners);
      if (all.length >= MAX) throw new Error(`the trial is full: ${MAX} partners`);
      if (all.some(p => p.email && p.email.toLowerCase() === request.email.toLowerCase())) throw new Error('this partner is already in the trial');
      const id = `P${Math.max(0, ...all.map(p => +p.id.slice(1))) + 1}`;
      this.kept(() => tracker.initPartner({ partner: id, stack }));
      return (s.partners[id] = { id, status: 'active', ref: request.ref || null, business: request.business, email: request.email, contact: contact || request.business, option, sites: list, start, agreement: request.consent.agreement, enrolledAt: this.iso(), weeks: {} });
    });
  }
  baseline(id, { minutes, tools = '', pain = '' }) {
    this.partner(this.load(), id); const m = number('minutes', minutes);
    return this.kept(() => tracker.recordBaseline({ partner: id, currentMinutes: m, tools, pain }));
  }

  week(p, t = this.now()) { return Math.floor((t - Date.parse(`${p.start}T00:00:00Z`)) / (7 * DAY)) + 1; }
  /** One job per partner at most: this week's check, if it is not done. A week that passed is never made up. */
  due(s = this.load()) {
    return Object.values(s.partners).filter(p => p.status === 'active').map(p => ({ p, n: this.week(p) }))
      .filter(({ p, n }) => n >= 1 && n <= WEEKS && !(p.weeks[n] && p.weeks[n].draftedAt)).map(({ p, n }) => ({ id: p.id, n }));
  }

  /** Runs everything that is due. Safe to start every day: a finished week is never run twice. */
  async run() {
    const unlock = this.lock(), done = [], failed = [], seen = new Map();
    try {
      for (const { id, n } of this.due()) {
        try { await this.runWeek(id, n, seen); done.push({ id, n }); this.log(`${id} week ${n}: report and message drafted`); }
        catch (e) { // one partner's trouble never stops the others; the next run tries again
          failed.push({ id, n, error: e.message }); this.log(`${id} week ${n}: NOT DONE, ${e.message}`);
          this.change(s => { const p = s.partners[id]; if (p) p.weeks[n] = { ...p.weeks[n], error: e.message, triedAt: this.iso() }; });
        }
      }
    } finally { unlock(); }
    return { done, failed };
  }
  async runWeek(id, n, seen = new Map()) {
    const s = this.load(), p = this.partner(s, id), dir = path.join(this.dir, id, `week-${n}`), needs = [];
    const inputs = [];
    for (const site of p.sites) {
      this.mayVisit(site, s);
      if (!seen.has(site.start)) seen.set(site.start, this.check(site));
      const raw = await seen.get(site.start);
      put(dir, `check-${site.id}.json`, raw);
      const input = toReportInput(raw); put(dir, `input-${site.id}.json`, input); inputs.push(input);
      if (raw.status !== 'completed') needs.push(`${site.name}: could not be checked (${raw.status.replace(/_/g, ' ')}). Read the report before sending it.`);
    }
    const before = p.sites.flatMap(site => { for (let k = n - 1; k > 0; k--) { const f = path.join(this.dir, id, `week-${k}`, `input-${site.id}.json`); if (fs.existsSync(f)) return [JSON.parse(fs.readFileSync(f, 'utf8'))]; } return []; });
    const make = recs => buildModel({ option: p.option, checks: inputs.flatMap(readChecks), previous: before.flatMap(readChecks), recs, client: p.business, sample: this.sample });
    let m = make(null), meter = null;
    const outputs = m.sites.reduce((t, x) => t + (x.score === null ? 0 : x.groups.length), 0); // "we could not open it" is not a finding to accept
    if (m.plan.recommendations && m.sites.some(x => x.groups.length)) {
      const w = await this.write(m.sites); meter = w.meter;
      if (w.recs) { put(dir, 'recommendations.json', w.recs); m = make(w.recs); }
      if (meter.written < meter.asked || !meter.asked) needs.push(`${meter.asked ? `${meter.asked - meter.written} of ${meter.asked}` : 'All'} recommendations use the standard advice, because no usable one was written.`);
      if (meter.written) needs.push('AI wrote the recommendations. Read them before sending.');
    }
    needs.push(...m.warnings);
    put(dir, 'report.html', render(m));
    const results = m.sites.map(x => { const c = x.changes, name = m.sites.length > 1 ? `${x.name}: ` : '';
      if (x.score === null) return `${name}we could not open this site this week, so it has no score. The report says what happened.`;
      const top = x.groups[0] ? ` Start with this: ${lower(x.groups[0].title)}.` : ' We found nothing to fix.';
      const moved = c ? ` Since last time: ${c.fixed.length} fixed, ${c.fresh.length} new.` : '';
      return `${name}${x.score} out of 100.${moved}${top}`; }).join('\n');
    const msg = fill(n, { contact: p.contact, results, outputs: outputs > 1 ? `${outputs} problems in the report` : 'points in the report', 'Your name': s.go ? s.go.name : 'Vinta' });
    put(dir, 'message.txt', `DRAFT. NOT SENT. Attach report.html.\nTo: ${p.email}\nSubject: ${msg.subject}\n\n${msg.body}\n`);
    this.change(st => { const q = st.partners[id]; if (!q || q.status !== 'active') return; // they left while it ran
      q.weeks[n] = { draftedAt: this.iso(), outputs, scores: Object.fromEntries(m.sites.map(x => [x.name, x.score])), needs, writer: meter && { by: meter.by, asked: meter.asked, written: meter.written, tokensIn: meter.tokensIn, tokensOut: meter.tokensOut, usd: meter.usd, usdUnknown: meter.usdUnknown, problems: meter.problems }, sentAt: null, answers: null }; });
  }

  /** A person sent the message by hand and says so. */
  sent(id, n) { return this.change(s => { const w = this.wk(s, id, n); if (w.sentAt) throw new Error(`${id} week ${n} is already marked as sent`); return (w.sentAt = this.iso()); }); }
  wk(s, id, n) { const w = this.partner(s, id).weeks[n]; if (!w || !w.draftedAt) throw new Error(`${id} has no report for week ${n}`); return w; }
  answers(id, n, given) {
    const out = this.record(id, n, given), d = this.partner(this.load(), id).decision;
    if (d) this.decide(id, { ...d, pay: d.pay ? 1 : 0 }); // a corrected week must reach the money gate too
    return out;
  }
  record(id, n, { used, accepted, support, ttfa, note = '', none = false }) {
    return this.change(s => {
      const w = this.wk(s, id, n); if (!w.sentAt) throw new Error(`${id} week ${n} was not sent yet, so there can be no answer to it`);
      const quiet = support === undefined ? 0 : number('support', support);
      if (none) { // silence counts as a week they did not use it, and says nothing about the findings
        this.kept(() => tracker.logWeek({ partner: id, n, used: 0, delivered: 0, accepted: 0, supportMinutes: quiet, note: 'no answer' }));
        return (w.answers = { used: false, accepted: null, support: quiet, none: true, at: this.iso() });
      }
      const a = number('accepted', accepted), m = number('support', support), t = ttfa === undefined ? null : number('ttfa', ttfa);
      if (!['0', '1'].includes(String(used))) throw new Error('used must be 1 or 0');
      if (!Number.isInteger(a) || a > w.outputs) throw new Error(`accepted must be a whole number from 0 to ${w.outputs}, the number of problems in that report`);
      this.kept(() => tracker.logWeek({ partner: id, n, used, delivered: w.outputs, accepted: a, supportMinutes: m, ttfaMin: t, note }));
      return (w.answers = { used: String(used) === '1', accepted: a, support: m, at: this.iso() });
    });
  }
  /** The price answer. Support time is the sum of the 4 weeks, because the gate is per month. */
  decide(id, { pay, option, reason = '' }) {
    return this.change(s => {
      const p = this.partner(s, id), yes = String(pay) === '1';
      if (!['0', '1'].includes(String(pay))) throw new Error('pay must be 1 or 0');
      if (yes && !['A', 'B'].includes(option)) throw new Error('a yes needs the option they would buy: A or B');
      if (!yes && !reason) throw new Error('a no needs the reason they gave');
      if (p.status === 'active') for (let n = 1; n <= WEEKS; n++) {
        const w = p.weeks[n], missed = n < this.week(p) && !(w && w.draftedAt);
        if (!missed && !(w && w.answers)) throw new Error(`${id}: week ${n} has no answers yet`);
      }
      if (p.status === 'stopped' && yes) throw new Error(`${id} left the trial early, so a yes does not count`);
      const support = Object.values(p.weeks).reduce((t, w) => t + (w.answers ? w.answers.support : 0), 0);
      this.kept(() => { tracker.recordDecision({ partner: id, option: yes ? option : null, supportMinutes: support, willingToPay: yes ? 1 : 0, cancellationReason: reason });
        if (yes) billing.recordIntent({ partner: id, option, supportMinutes: support }); else billing.clearIntent(id); });
      if (p.status === 'active') p.status = 'finished';
      return (p.decision = { pay: yes, option: yes ? option : null, support, reason });
    });
  }
  /** They want out. No more checks from this moment. */
  stop(id, { reason }) {
    if (!reason) throw new Error('give the reason, or "none given"');
    this.change(s => { const p = this.partner(s, id); if (p.status !== 'active') throw new Error(`${id} is not active`); p.status = 'stopped'; p.stoppedAt = this.iso(); });
    return this.decide(id, { pay: 0, reason });
  }
  /** Deletes everything that names them. Numbers stay, as section 6 of the agreement says. The form's store is separate: trial.js clears it first. */
  forget(id) {
    const ref = this.change(s => { const p = this.partner(s, id); if (p.status === 'active') throw new Error(`${id} is still active: stop it first`); const ref = p.ref;
      const weeks = Object.fromEntries(Object.entries(p.weeks).map(([n, w]) => [n, { draftedAt: w.draftedAt, outputs: w.outputs, sentAt: w.sentAt, answers: w.answers }]));
      s.partners[id] = { id, status: p.status, option: p.option, start: p.start, sites: [], weeks, decision: p.decision && { ...p.decision, reason: '' }, forgottenAt: this.iso() }; return ref; });
    this.kept(() => { const t = tracker.loadState(), q = t.partners[id]; if (q) { q.stack = q.note = ''; if (q.baseline) q.baseline.tools = q.baseline.pain = ''; Object.values(q.weeks).forEach(w => { w.note = ''; }); if (q.decision) q.decision.cancellation_reason = ''; tracker.saveState(t); } });
    fs.rmSync(path.join(this.dir, id), { recursive: true, force: true });
    return ref;
  }

  status(s = this.load()) {
    return Object.values(s.partners).map(p => {
      const n = this.week(p), todo = [];
      for (let k = 1; k <= Math.min(n, WEEKS); k++) { const w = p.weeks[k];
        if (!w || !w.draftedAt) { if (p.status === 'active') todo.push(k === n ? `week ${k}: check is due${w && w.error ? ` (last try failed: ${w.error})` : ''}` : `week ${k}: missed`); }
        else if (p.status !== 'stopped' && !p.forgottenAt) { if (!w.sentAt) todo.push(`week ${k}: read and send the message`, ...w.needs.map(x => `   ${x}`)); else if (!w.answers) todo.push(`week ${k}: write down their answers`); } }
      if (p.status === 'active' && p.weeks[WEEKS] && p.weeks[WEEKS].answers) todo.push('ask the price question and write down the answer');
      return { id: p.id, business: p.business || '(deleted)', option: p.option, status: p.status, week: n < 1 ? `starts ${p.start}` : n > WEEKS ? 'over' : n, todo };
    });
  }
  /** The packet's gates. No verdict until every place is filled and every partner has answered. */
  evaluate() {
    const s = this.load(), all = Object.values(s.partners), open = all.filter(p => !p.decision).map(p => p.id);
    const r = this.kept(() => tracker.evaluate()), b = this.kept(() => billing.summarize());
    const final = all.length === MAX && !open.length;
    return { final, waitingFor: final ? [] : [...(all.length < MAX ? [`${MAX - all.length} more partners`] : []), ...open.map(x => `${x}'s price answer`)], verdict: final ? r.branch : 'NOT YET', action: final ? r.branch_action : 'Keep going. Do not read anything into the numbers so far.', gates: r.gates, perPartner: r.per_partner, billing: b };
  }

  lock() {
    const f = path.join(this.dir, 'run.lock');
    for (let i = 0; i < 2; i++) {
      try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); return () => fs.rmSync(f, { force: true }); }
      catch (e) { if (e.code !== 'EEXIST') throw e; }
      const pid = Number(fs.readFileSync(f, 'utf8')); let alive = true;
      try { process.kill(pid, 0); } catch (e) { alive = e.code === 'EPERM'; }
      if (alive) throw new Error(`another run is working (process ${pid})`);
      fs.rmSync(f, { force: true });
    }
    throw new Error('could not take the run lock');
  }
}
const put = (dir, name, v) => { fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); fs.writeFileSync(path.join(dir, name), typeof v === 'string' ? v : JSON.stringify(v, null, 2) + '\n', { mode: 0o600 }); };
const lower = t => t.charAt(0).toLowerCase() + t.slice(1);
function number(what, v) { const n = Number(v); if (v === undefined || v === '' || v === null || !Number.isFinite(n) || n < 0) throw new Error(`${what} must be a number, 0 or more`); return n; }
module.exports = { Trial, DEFAULT_DIR, WEEKS, MAX };
