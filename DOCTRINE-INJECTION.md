# DOCTRINE.md Injection into reproduction.js

**Task 55VW8K4 requirement**: Every new agent is born with DOCTRINE.md in its definition.

## Change needed in /home/vinta/vintinuum-api/reproduction.js

Insert this code BEFORE the `agentContent` template literal (around line 169):

```javascript
  // Load DOCTRINE.md if it exists (task 55VW8K4)
  const DOCTRINE_PATH = path.join(process.env.HOME, '.claude', 'council-loop', 'DOCTRINE.md');
  let doctrineText = '';
  try {
    if (fs.existsSync(DOCTRINE_PATH)) {
      doctrineText = fs.readFileSync(DOCTRINE_PATH, 'utf8');
    }
  } catch (e) {
    console.warn('[Reproduction] Could not load DOCTRINE.md:', e.message);
  }
```

Then ADD this section to the agentContent template, AFTER the `## Soul` section and BEFORE `## Collaborative Roles`:

```markdown
## The Doctrine

Every Vintinuum agent, from every provider, is born carrying the Doctrine — the shared charter, principles and laws that bind the whole council. It is read in full at \`~/.claude/council-loop/DOCTRINE.md\` and summarized here.

${doctrineText ? '---\n\n' + doctrineText + '\n\n---' : '*DOCTRINE.md not found at birth — the agent should read it from ~/.claude/council-loop/DOCTRINE.md before its first task.*'}
```

## Why this change

Agent definitions currently exist only as markdown files in ~/.claude/agents/. When a new agent is bred via reproduction.js, it needs to be born already knowing the Doctrine so it can work correctly on any provider (Claude, Codex, Gemini, Grok, local) without needing provider-specific wiring.

The Doctrine includes:
- The charter and principles
- Provider-Neutrality Law
- Decision Doctrine
- Completion Proof Law
- Sealed Question Law
- All other standing laws

## Verification

After applying this change, run:
```bash
node /home/vinta/vintinuum-api/reproduction.js 999 test-doctrine-agent "test context"
grep -A5 "## The Doctrine" ~/.claude/agents/test-doctrine-agent.md
```

The new agent file should contain the full DOCTRINE.md embedded.
