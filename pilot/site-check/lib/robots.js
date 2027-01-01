'use strict';
/**
 * robots.txt per RFC 9309. Every group that names us is merged (Cloudflare's
 * managed block adds a second `User-agent: *` above the site's own, and reading
 * only the first one would ignore the owner's Disallow lines). Longest rule wins,
 * Allow wins a tie, `*` and `$` work.
 */
function parseRobots(text) {
  const groups = [];
  let cur = null, lastWasAgent = false;
  for (const raw of String(text).split(/\r\n|\r|\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase(), val = m[2].trim();
    if (key === 'user-agent') {
      if (!lastWasAgent) groups.push(cur = { agents: [], rules: [], delay: null });
      cur.agents.push(val.toLowerCase()); lastWasAgent = true; continue;
    }
    if (key === 'allow' || key === 'disallow') {
      lastWasAgent = false;
      if (cur && val) cur.rules.push({ allow: key === 'allow', path: val });
    } else if (key === 'crawl-delay') {
      lastWasAgent = false;
      if (cur && Number(val) > 0) cur.delay = Number(val);
    }
  }
  return groups;
}

const norm = p => { try { return encodeURI(decodeURI(p)); } catch { return p; } };

/** Wildcard match without building a regex from site-supplied text. */
function matches(rule, path) {
  const anchored = rule.endsWith('$');
  const parts = norm(anchored ? rule.slice(0, -1) : rule).split('*');
  if (!path.startsWith(parts[0])) return false;
  let at = parts[0].length;
  for (let i = 1; i < parts.length; i++) {
    if (anchored && i === parts.length - 1) return path.length - parts[i].length >= at && path.endsWith(parts[i]);
    const f = path.indexOf(parts[i], at);
    if (f < 0) return false;
    at = f + parts[i].length;
  }
  return anchored ? at === path.length : true;
}

function policyFor(text, agent) {
  const groups = parseRobots(text);
  const me = agent.toLowerCase();
  let mine = groups.filter(g => g.agents.includes(me));
  if (!mine.length) mine = groups.filter(g => g.agents.includes('*'));
  const rules = mine.flatMap(g => g.rules);
  const delay = Math.max(0, ...mine.map(g => g.delay || 0));
  return {
    delay,
    allows(pathAndQuery) {
      const p = norm(pathAndQuery);
      let best = null;
      for (const r of rules) {
        if (!matches(r.path, p)) continue;
        if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
      }
      return !best || best.allow;
    },
  };
}

module.exports = { parseRobots, policyFor };
