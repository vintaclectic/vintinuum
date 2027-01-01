'use strict';
// Check JSON in, report model out. No HTML here.
const crypto = require('crypto');
const { ruleFor } = require('./rules');

const LEVEL = { critical: 'high', high: 'high', error: 'high', serious: 'high', medium: 'medium', warning: 'medium', warn: 'medium', moderate: 'medium', low: 'low', info: 'low', minor: 'low', notice: 'low' };
const ORDER = { high: 0, medium: 1, low: 2 };
// What a problem takes off 100: the first case, each extra case, and the most it can take.
const COST = { high: [12, 3, 24], medium: [6, 2, 12], low: [2, 1, 4] };
const OPTIONS = {
  A: { name: 'Report', sites: 1, recommendations: false },
  B: { name: 'Report and recommendations', sites: 3, recommendations: true },
};

const tidyUrl = u => String(u || '').trim().replace(/#.*$/, '').replace(/\/+$/, '').toLowerCase();

/** Accepts one check, a list of checks, or {results:[...]} / {sites:[...]}. Throws rather than guess. */
function readChecks(raw) {
  const list = Array.isArray(raw) ? raw : Array.isArray(raw && raw.results) ? raw.results : Array.isArray(raw && raw.sites) ? raw.sites : [raw];
  return list.map(c => {
    if (!c || typeof c !== 'object') throw new Error('check JSON is empty or not an object');
    const url = typeof c.site === 'string' ? c.site : (c.site && c.site.url) || c.url;
    if (!url) throw new Error('check JSON has no site address (site.url)');
    const findings = c.findings || c.issues;
    if (!Array.isArray(findings)) throw new Error(`check JSON for ${url} has no findings list`);
    const checkedAt = c.checkedAt || c.checked_at || c.startedAt || c.generatedAt;
    if (!checkedAt || Number.isNaN(Date.parse(checkedAt))) throw new Error(`check JSON for ${url} has no readable check date (checkedAt)`);
    const pages = (c.pages || [{ url }]).map(p => (typeof p === 'string' ? { url: p } : p));
    return {
      url, name: (c.site && c.site.name) || c.name || String(url).replace(/^https?:\/\//, '').replace(/\/$/, ''),
      checkedAt: new Date(checkedAt).toISOString(), pages,
      checks: (c.checks || []).map(k => ({ id: k.id, label: k.label || k.name || k.id, status: k.status, covers: k.covers || [], note: k.note || '' })),
      limits: c.limits || [],
      findings: findings.map(f => {
        const level = LEVEL[String(f.severity || f.level || '').toLowerCase()];
        if (!level) throw new Error(`finding "${f.message || f.id}" on ${url} has no severity we know (${f.severity})`);
        const rule = ruleFor(f);
        return { rule, level, message: String(f.message || ''), page: f.page || f.url || url, where: f.where || (f.line ? `line ${f.line}` : ''), evidence: String(f.evidence || '') };
      }),
    };
  });
}

// The same problem next week must get the same key, so line numbers stay out of it.
const keyOf = f => [f.rule.id, tidyUrl(f.page), (f.evidence || f.message).trim()].join('|');
const opened = p => !p.error && !(p.status >= 400);

function groupFindings(check) {
  const by = new Map();
  for (const f of check.findings) {
    if (!by.has(f.rule.id)) by.set(f.rule.id, { rule: f.rule, level: f.level, items: [] });
    const g = by.get(f.rule.id);
    g.items.push(f);
    if (ORDER[f.level] < ORDER[g.level]) g.level = f.level;
  }
  const groups = [...by.values()];
  for (const g of groups) {
    const [first, extra, cap] = COST[g.level];
    g.points = Math.min(cap, first + extra * (g.items.length - 1));
    g.title = g.rule.title(g.items.length);
    g.fingerprint = crypto.createHash('sha256').update(g.items.map(keyOf).sort().join('\n')).digest('hex').slice(0, 16);
  }
  return groups.sort((a, b) => ORDER[a.level] - ORDER[b.level] || b.points - a.points || b.rule.rank - a.rule.rank || a.rule.id.localeCompare(b.rule.id));
}

/** null means "we could not look", which is never the same as a good score. */
function scoreOf(check, groups) {
  if (!check.pages.length || !check.pages.some(opened)) return null;
  return Math.max(0, 100 - groups.reduce((t, g) => t + g.points, 0));
}

function compare(now, before) {
  const left = new Map();
  for (const f of before.findings) { const k = keyOf(f); left.set(k, [...(left.get(k) || []), f]); }
  const out = { fixed: [], fresh: [], open: [], unknown: [] };
  const pagesBefore = new Set(before.pages.filter(opened).map(p => tidyUrl(p.url)));
  for (const f of now.findings) {
    const same = left.get(keyOf(f));
    if (same && same.length) { same.shift(); out.open.push(f); }
    else out.fresh.push({ ...f, pageIsNew: !pagesBefore.has(tidyUrl(f.page)) });
  }
  // Gone from the list is only "fixed" if we really looked again.
  const pagesNow = new Set(now.pages.filter(opened).map(p => tidyUrl(p.url)));
  const notRun = new Set(now.checks.filter(k => k.status === 'skipped').flatMap(k => [k.id, ...k.covers]));
  for (const f of [...left.values()].flat()) {
    const looked = (pagesNow.has(tidyUrl(f.page)) || f.rule.id === 'unreachable' && pagesNow.size) && !notRun.has(f.rule.id);
    (looked ? out.fixed : out.unknown).push(f);
  }
  return out;
}

function buildModel({ option, checks, previous = [], recs = null, client = '', sample = '' }) {
  const plan = OPTIONS[option];
  if (!plan) throw new Error(`option must be A or B (got ${option}). Option C is not part of the pilot.`);
  if (!checks.length) throw new Error('no check to report on');
  if (checks.length > plan.sites) throw new Error(`Option ${option} covers up to ${plan.sites} site${plan.sites > 1 ? 's' : ''}; got ${checks.length}`);
  const warnings = [];
  const sites = checks.map(check => {
    const groups = groupFindings(check);
    const score = scoreOf(check, groups);
    const before = previous.filter(p => tidyUrl(p.url) === tidyUrl(check.url)).sort((a, b) => a.checkedAt < b.checkedAt ? 1 : -1)[0] || null;
    if (before && before.checkedAt >= check.checkedAt) throw new Error(`the previous check for ${check.url} is not older than this one`);
    const beforeScore = before ? scoreOf(before, groupFindings(before)) : null;
    if (plan.recommendations) for (const g of groups) {
      const r = recs && (recs.items || []).find(x => tidyUrl(x.site) === tidyUrl(check.url) && x.rule === g.rule.id);
      if (r && r.fingerprint === g.fingerprint) g.rec = { ...r, writtenBy: recs.writtenBy };
      else {
        if (r) warnings.push(`${check.url} ${g.rule.id}: the written recommendation is for an older set of findings; used the rulebook instead`);
        g.rec = { steps: g.rule.steps, example: g.rule.example || '', who: g.rule.who };
      }
    }
    return { ...check, groups, score, before, beforeScore, delta: score !== null && beforeScore !== null ? score - beforeScore : null, changes: before ? compare(check, before) : null };
  });
  return { option, plan, sites, client, sample, warnings, checkedAt: sites.map(x => x.checkedAt).sort().pop() };
}

module.exports = { readChecks, buildModel, groupFindings, scoreOf, compare, COST, OPTIONS };
