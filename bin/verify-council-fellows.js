#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const council = path.join(os.homedir(), '.claude', 'council-loop');
const workshop = require(path.join(council, 'bin', 'idea-workshop.js'));
const sources = path.join(__dirname, '..', 'docs', 'agents');

async function main() {
  const cases = {
    tessera: 'Teach a learner to transfer the shared mission from a verified case with a council mentor',
    metron: 'Calibrate routing outcomes across matched runs; separate pending cases, retries and justified refusals before evaluating a held-out cohort',
  };
  let checks = 0;
  const port = process.env.VINTASK_GUI_PORT ||
    fs.readFileSync(path.join(council, 'state', 'gui-port'), 'utf8').trim();
  const response = await fetch(`http://127.0.0.1:${port}/api/agents-detail`, {
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(response.status, 200, 'live council board roster');
  checks++;
  const { agents } = await response.json();
  const roster = workshop.loadRoster();
  for (const [name, prompt] of Object.entries(cases)) {
    const agent = roster.find(entry => entry.name === name);
    assert.ok(agent, `workshop registered ${name}`);
    checks++;
    assert.equal(fs.readFileSync(agent.file, 'utf8'), fs.readFileSync(path.join(sources, name + '.md'), 'utf8'));
    checks++;
    assert.equal(agent.model, '', `${name} inherits the routed model`);
    checks++;
    assert.equal(agents.filter(entry => entry.name === name).length, 1);
    checks++;
    const candidates = workshop.analyzeIdea(prompt).candidates;
    assert.equal(candidates[0].name, name, `workshop matched ${name}'s specialty`);
    checks++;
  }
  console.log(`${checks}/${checks} passed on the live roster and workshop`);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
