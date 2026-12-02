# FINDING: Does anonymizing actor_username break /api/audit/verify?

**Task:** F669Q5U  
**Date:** 2026-11-22  
**Investigation:** Measured impact of account deletion's actor_username anonymization on audit chain verification

---

## ANSWER: NO (but latent design flaw)

Anonymizing `unified_audit_log.actor_username` to `'[deleted]'` **does NOT break** `/api/audit/verify` in its current implementation, but the stored hashes no longer match the data, creating a latent vulnerability if hash recalculation is ever added.

---

## MEASURED FACTS

### 1. The Hash Includes actor_username
**File:** `server/audit/audit-service.js:141-152`

```javascript
function generateEntryHash(entry) {
  const data = JSON.stringify({
    id: entry.id,
    actor: entry.actor_username,  // <-- INCLUDES actor_username
    action: entry.action_type,
    target: entry.target_identifier,
    metadata: entry.metadata,
    previous_hash: entry.previous_hash,
    created_at: entry.created_at,
  });
  return crypto.createHash('sha256').update(data).digest('hex');
}
```

### 2. Account Deletion Anonymizes actor_username
**File:** `server/account-deletion.js:355`

```javascript
'unified_audit_log.actor_username': 'anonymize',  // -> '[deleted]'
```

### 3. verifyHashChain Only Checks Linkage, Never Recalculates
**File:** `server/audit/audit-service.js:618-654`

```javascript
export function verifyHashChain(limit = 1000) {
  // ...
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const nextEntry = entries[i + 1];

    if (nextEntry && nextEntry.previous_hash !== entry.entry_hash) {
      // Only checks that previous_hash matches prior entry_hash
      // DOES NOT recalculate hash from data
      return { valid: false, broken_at: entry.id, ... };
    }
  }
  return { valid: true, entries_checked: entries.length, ... };
}
```

### 4. The Endpoint Exists
**File:** `server/audit/audit-api.js:121-137`

```javascript
router.get('/verify', requireAuth, requireGodTier, auditReadLimiter, (req, res) => {
  const result = auditService.verifyHashChain(limit);
  res.json({ success: true, ...result });
});
```

---

## TEST RESULTS

**Test file:** `test-audit-anonymization.js` (created for this investigation)

**Before anonymization:**
- verifyHashChain (linkage only): ✓ PASS
- verifyHashChain (with recalculation): ✓ PASS

**After anonymization (actor_username → '[deleted]'):**
- verifyHashChain (linkage only): ✓ PASS ← Current /api/audit/verify behavior
- verifyHashChain (with recalculation): ✗ FAIL ← Would break if ever added

**Measured hash mismatch:**
```
Entry ID=1 after anonymization:
  stored_hash:       947d5fa0a5f970bcada5f6f2a0bbc4205344aa333e5eb24e3fcae218755cc6bd
  recalculated_hash: a230d01ff7294944fe1a8f8a6f9d5475d3f9d5a4cc1b7767f5d9af1c923b25b3
```

The hashes differ because `actor: "testuser123"` was hashed, but the row now says `actor_username: "[deleted]"`.

---

## WHY IT DOESN'T BREAK (and why it's still wrong)

### Current Implementation is Safe
`verifyHashChain()` only verifies the **chain structure**:
- It checks that `entry[N].entry_hash == entry[N+1].previous_hash`
- It never recalculates what the hash **should** be from the data
- The stored hashes remain unchanged by anonymization
- Therefore the chain linkage remains intact

### The Latent Design Flaw
The stored hash **no longer matches the data it claims to protect**:
- The hash was computed with `actor: "realusername"`
- The row now says `actor_username: "[deleted]"`
- Any future feature that recalculates hashes will detect this as tampering
- The comment in `account-deletion.js:621` claims scrubbing "cannot break /api/audit/verify" but doesn't explain this subtle distinction

---

## RECOMMENDATION

**Option A (Hash a stable form):** ✓ RECOMMENDED
Modify `generateEntryHash` to hash `actor_id` (numeric, never changes) instead of `actor_username`:

```javascript
function generateEntryHash(entry) {
  const data = JSON.stringify({
    id: entry.id,
    actor: entry.actor_id || entry.actor_username,  // Stable form
    action: entry.action_type,
    target: entry.target_identifier,
    metadata: entry.metadata,
    previous_hash: entry.previous_hash,
    created_at: entry.created_at,
  });
  return crypto.createHash('sha256').update(data).digest('hex');
}
```

This makes the hash robust against username changes (account deletion, username changes, etc.).

**Option B (Record anonymization as a chain event):**
When anonymizing a user, insert a special audit entry:
```javascript
logAction({
  actor_username: '[system]',
  action_type: 'audit.anonymize',
  action_category: 'audit',
  action_description: `Anonymized ${count} entries for deleted user ${username}`,
  metadata: { affected_ids: [1, 2, 5] },
  severity: 'high',
});
```

**Option C (Document the limitation):**
If hash recalculation is never planned, document that:
- `verifyHashChain` verifies chain integrity only, not data-to-hash consistency
- Hash recalculation is not supported after GDPR anonymization
- This is an intentional tradeoff for privacy compliance

---

## FILES REFERENCED

- `server/audit/audit-service.js` (hash generation and verification)
- `server/audit/audit-api.js` (the /api/audit/verify endpoint)
- `server/account-deletion.js` (anonymization policy)
- `test-audit-anonymization.js` (this investigation's test fixture)

---

**Conclusion:** The current implementation is safe, but the design is fragile. Option A (hash a stable actor_id) is the cleanest fix.
