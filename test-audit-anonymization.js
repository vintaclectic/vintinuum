/**
 * Test: Does anonymizing unified_audit_log.actor_username break /api/audit/verify?
 * Task F669Q5U - Measure verify behavior before/after account deletion anonymization
 */

import Database from 'better-sqlite3';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import path from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Use an in-memory test database to avoid affecting production
const db = new Database(':memory:');

// Initialize audit schema
db.exec(`
  CREATE TABLE unified_audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_username TEXT NOT NULL,
    actor_id TEXT,
    actor_ip TEXT,
    action_type TEXT NOT NULL,
    action_category TEXT NOT NULL,
    action_description TEXT NOT NULL,
    target_type TEXT,
    target_id TEXT,
    target_identifier TEXT,
    metadata TEXT,
    result TEXT CHECK(result IN ('success', 'failure', 'partial')) DEFAULT 'success',
    error_message TEXT,
    severity TEXT CHECK(severity IN ('low', 'medium', 'high', 'critical')) DEFAULT 'medium',
    previous_hash TEXT,
    entry_hash TEXT,
    created_at INTEGER DEFAULT (unixepoch()),
    CHECK(json_valid(metadata) OR metadata IS NULL)
  );
`);

// Copy of generateEntryHash from audit-service.js
function generateEntryHash(entry) {
  const data = JSON.stringify({
    id: entry.id,
    actor: entry.actor_username,  // <-- THIS INCLUDES actor_username
    action: entry.action_type,
    target: entry.target_identifier,
    metadata: entry.metadata,
    previous_hash: entry.previous_hash,
    created_at: entry.created_at,
  });
  return crypto.createHash('sha256').update(data).digest('hex');
}

// Copy of verifyHashChain from audit-service.js
function verifyHashChain(limit = 1000) {
  try {
    const entries = db.prepare(`
      SELECT id, entry_hash, previous_hash
      FROM unified_audit_log
      ORDER BY id ASC
      LIMIT ?
    `).all(limit);

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const nextEntry = entries[i + 1];

      if (nextEntry && nextEntry.previous_hash !== entry.entry_hash) {
        console.error(`Hash chain broken between entries ${entry.id} and ${nextEntry.id}`);
        return {
          valid: false,
          broken_at: entry.id,
          message: 'Hash chain integrity compromised',
        };
      }
    }

    return {
      valid: true,
      entries_checked: entries.length,
      message: 'Hash chain intact',
    };
  } catch (error) {
    console.error('Failed to verify hash chain:', error);
    return {
      valid: false,
      error: error.message,
    };
  }
}

// New function: verify by RECALCULATING hashes (what verifyHashChain doesn't do)
function verifyHashChainWithRecalculation(limit = 1000) {
  try {
    const entries = db.prepare(`
      SELECT *
      FROM unified_audit_log
      ORDER BY id ASC
      LIMIT ?
    `).all(limit);

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const recalculated = generateEntryHash(entry);

      if (recalculated !== entry.entry_hash) {
        console.error(`Hash mismatch at entry ${entry.id}: stored=${entry.entry_hash.substring(0, 16)}..., recalculated=${recalculated.substring(0, 16)}...`);
        return {
          valid: false,
          broken_at: entry.id,
          message: 'Hash recalculation failed - stored hash does not match data',
          stored_hash: entry.entry_hash,
          recalculated_hash: recalculated,
        };
      }

      const nextEntry = entries[i + 1];
      if (nextEntry && nextEntry.previous_hash !== entry.entry_hash) {
        console.error(`Hash chain broken between entries ${entry.id} and ${nextEntry.id}`);
        return {
          valid: false,
          broken_at: entry.id,
          message: 'Hash chain integrity compromised',
        };
      }
    }

    return {
      valid: true,
      entries_checked: entries.length,
      message: 'Hash chain intact (with recalculation)',
    };
  } catch (error) {
    console.error('Failed to verify hash chain with recalculation:', error);
    return {
      valid: false,
      error: error.message,
    };
  }
}

// Helper: insert an audit entry with proper hash chain
function logAction(entry) {
  const previousHash = db.prepare('SELECT entry_hash FROM unified_audit_log ORDER BY id DESC LIMIT 1').get()?.entry_hash || null;

  const stmt = db.prepare(`
    INSERT INTO unified_audit_log (
      actor_username, actor_id, action_type, action_category, action_description,
      target_type, target_identifier, metadata, result, severity, previous_hash
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const info = stmt.run(
    entry.actor_username,
    entry.actor_id || null,
    entry.action_type,
    entry.action_category,
    entry.action_description,
    entry.target_type || null,
    entry.target_identifier || null,
    entry.metadata ? JSON.stringify(entry.metadata) : null,
    entry.result || 'success',
    entry.severity || 'medium',
    previousHash
  );

  const entryId = info.lastInsertRowid;
  const insertedEntry = db.prepare('SELECT * FROM unified_audit_log WHERE id = ?').get(entryId);
  const entryHash = generateEntryHash(insertedEntry);
  db.prepare('UPDATE unified_audit_log SET entry_hash = ? WHERE id = ?').run(entryHash, entryId);

  return entryId;
}

console.log('=== AUDIT CHAIN ANONYMIZATION TEST ===\n');

// STEP 1: Create a test chain with real usernames
console.log('STEP 1: Creating test audit chain with real usernames...');
logAction({
  actor_username: 'testuser123',
  actor_id: '42',
  action_type: 'user_mgmt.create',
  action_category: 'user_mgmt',
  action_description: 'Created account',
  target_type: 'user',
  target_identifier: 'testuser123',
});

logAction({
  actor_username: 'testuser123',
  actor_id: '42',
  action_type: 'watch_party.create',
  action_category: 'watch_party',
  action_description: 'Created watch party',
  target_type: 'party',
  target_identifier: 'test-party',
});

logAction({
  actor_username: 'admin',
  actor_id: '1',
  action_type: 'user_mgmt.ban',
  action_category: 'user_mgmt',
  action_description: 'Banned user testuser123',
  target_type: 'user',
  target_identifier: 'testuser123',
});

console.log('Created 3 audit entries\n');

// STEP 2: Verify chain BEFORE anonymization
console.log('STEP 2: Verifying chain BEFORE anonymization...');
const beforeLinkage = verifyHashChain();
console.log('  verifyHashChain (linkage only):', JSON.stringify(beforeLinkage, null, 2));

const beforeRecalc = verifyHashChainWithRecalculation();
console.log('  verifyHashChain (with recalculation):', JSON.stringify(beforeRecalc, null, 2));
console.log();

// STEP 3: Anonymize the actor_username (simulate account deletion)
console.log('STEP 3: Anonymizing actor_username for testuser123 (simulating account deletion)...');
db.prepare(`
  UPDATE unified_audit_log
  SET actor_username = '[deleted]'
  WHERE actor_username = 'testuser123'
`).run();

const anonymized = db.prepare(`SELECT id, actor_username, action_type FROM unified_audit_log WHERE actor_username = '[deleted]'`).all();
console.log(`Anonymized ${anonymized.length} entries:`, anonymized.map(e => `ID=${e.id}, action=${e.action_type}`).join(', '));
console.log();

// STEP 4: Verify chain AFTER anonymization
console.log('STEP 4: Verifying chain AFTER anonymization...');
const afterLinkage = verifyHashChain();
console.log('  verifyHashChain (linkage only):', JSON.stringify(afterLinkage, null, 2));

const afterRecalc = verifyHashChainWithRecalculation();
console.log('  verifyHashChain (with recalculation):', JSON.stringify(afterRecalc, null, 2));
console.log();

// STEP 5: Summary
console.log('=== SUMMARY ===');
console.log(`Current /api/audit/verify (linkage only):   ${afterLinkage.valid ? 'PASS ✓' : 'FAIL ✗'}`);
console.log(`If recalculation were added:                ${afterRecalc.valid ? 'PASS ✓' : 'FAIL ✗'}`);
console.log();

if (afterLinkage.valid && !afterRecalc.valid) {
  console.log('FINDING: Anonymization does NOT break the CURRENT /api/audit/verify implementation,');
  console.log('         because verifyHashChain only checks chain linkage, not hash recalculation.');
  console.log('         However, the stored hashes NO LONGER MATCH the data (actor changed),');
  console.log('         so any future feature that recalculates hashes WILL detect tampering.');
  console.log();
  console.log('RECOMMENDATION: Either:');
  console.log('  (a) Hash a stable form without actor_username, OR');
  console.log('  (b) Record anonymization as a chain event with a special hash type, OR');
  console.log('  (c) Document that hash recalculation is not supported after anonymization');
}

db.close();
