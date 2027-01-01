'use strict';
// The form stays closed until the server says it is open.
(() => {
  const API = ['localhost', '127.0.0.1'].includes(location.hostname) ? '' : 'https://api.vintaclectic.com';
  const $ = id => document.getElementById(id), form = $('ask'), send = $('send'), note = $('note');
  const NAMES = ['business', 'site', 'email', 'worry', 'consent'];
  const say = (text, bad) => { note.textContent = text; note.classList.toggle('bad', !!bad); };
  const mark = (name, text) => { const e = $(name + '-error'), i = $(name); e.textContent = text || ''; e.hidden = !text; text ? i.setAttribute('aria-invalid', 'true') : i.removeAttribute('aria-invalid'); };
  const EMPTY = { business: 'Enter your business name.', site: 'Enter the public address of the site, like www.yourbusiness.com.', email: 'Enter an email address, like name@yourbusiness.com.', worry: 'Tell us what worries you about the site. One line is enough.', consent: 'Tick the box to agree, or leave without sending.' };
  const show = fields => { NAMES.forEach(n => mark(n, fields[n])); const first = NAMES.find(n => fields[n]); if (first) $(first).focus(); };
  const open = yes => { $('fields').disabled = !yes; };

  fetch(API + '/api/website-check/status').then(r => r.json()).then(s => {
    if (s.open !== true) return say('Requests are not open yet. You can read everything here, but the form cannot be sent.');
    open(true); say('');
  }).catch(() => say('The form cannot be reached right now. Reload the page to try again.', true));

  // A link to the agreement opens it, so nobody agrees to a folded page.
  const unfold = () => { if (location.hash === '#agreement') $('terms').open = true; };
  addEventListener('hashchange', unfold); unfold();
  document.querySelectorAll('a[href="#agreement"]').forEach(a => a.addEventListener('click', () => { $('terms').open = true; }));

  NAMES.forEach(n => $(n).addEventListener('input', () => mark(n, '')));
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    if ($('fields').disabled) return;
    const data = { extra: $('extra').value, agreement: form.dataset.agreement, consent: $('consent').checked };
    NAMES.slice(0, 4).forEach(n => { data[n] = $(n).value; });
    const missing = {}; NAMES.forEach(n => { if (n === 'consent' ? !data.consent : !data[n].trim()) missing[n] = EMPTY[n]; });
    if (Object.keys(missing).length) { show(missing); return say('Some answers are missing. Nothing was sent.', true); }
    send.textContent = 'Sending'; open(false); say('');
    let r, j;
    try { r = await fetch(API + '/api/website-check/apply', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }); j = await r.json(); } catch { r = null; }
    send.textContent = 'Ask for a place';
    if (r && r.status === 201) {
      $('sent-ref').textContent = j.ref; $('sent-email').textContent = data.email.trim();
      form.hidden = true; $('sent').hidden = false; $('sent-title').focus(); return;
    }
    open(true);
    if (!r) return say('We could not reach the server, so we cannot tell if your request arrived. Send it again: we only keep one copy.', true);
    show(j.fields || {}); say(j.error || 'Your request was not saved. Try again later.', true);
  });
})();
