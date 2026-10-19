#!/usr/bin/env node
/**
 * DirHaven DNS Fix - Automated Cloudflare Setup
 *
 * Creates DNS records and Page Rules to redirect:
 *   dirhaven.com → app.dirhaven.com
 *   www.dirhaven.com → app.dirhaven.com
 *
 * Requirements:
 *   - CF_API_TOKEN env var (Cloudflare API token)
 *   - CF_ZONE_ID_DIRHAVEN env var (Zone ID for dirhaven.com)
 *
 * Reversibility:
 *   Logs all created resource IDs to /tmp/dirhaven-dns-fix-YYYYMMDD-HHMMSS.json
 *   To undo: use the logged IDs to DELETE via Cloudflare API
 */

const https = require('https');
const fs = require('fs');

// Load credentials
require('dotenv').config({ path: '/home/vinta/vintinuum-api/.env' });
const CF_API_TOKEN = process.env.CF_API_TOKEN;
const CF_ZONE_ID = process.env.CF_ZONE_ID_DIRHAVEN;

if (!CF_API_TOKEN || !CF_ZONE_ID) {
  console.error('❌ Missing credentials. Required env vars:');
  console.error('   - CF_API_TOKEN');
  console.error('   - CF_ZONE_ID_DIRHAVEN');
  console.error('\nAdd to /home/vinta/vintinuum-api/.env');
  process.exit(1);
}

// Log file for rollback
const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
const logFile = `/tmp/dirhaven-dns-fix-${timestamp}.json`;
const createdResources = {
  timestamp: new Date().toISOString(),
  zone_id: CF_ZONE_ID,
  dns_records: [],
  page_rules: []
};

// Cloudflare API helper
function cfApi(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'api.cloudflare.com',
      port: 443,
      path: `/client/v4${path}`,
      method,
      headers: {
        'Authorization': `Bearer ${CF_API_TOKEN}`,
        'Content-Type': 'application/json'
      }
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (parsed.success) {
            resolve(parsed.result);
          } else {
            reject(new Error(`API error: ${JSON.stringify(parsed.errors)}`));
          }
        } catch (e) {
          reject(e);
        }
      });
    });

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function main() {
  console.log('🚀 DirHaven DNS Fix - Starting automation\n');
  console.log(`Zone ID: ${CF_ZONE_ID}`);
  console.log(`Log file: ${logFile}\n`);

  try {
    // Step 1: Create apex DNS record (A record with dummy IP)
    console.log('📝 Creating DNS record for dirhaven.com (apex)...');
    const apexRecord = await cfApi('POST', `/zones/${CF_ZONE_ID}/dns_records`, {
      type: 'A',
      name: '@',
      content: '192.0.2.1', // Dummy IP (RFC 5737 documentation range)
      ttl: 1, // Auto
      proxied: true
    });
    createdResources.dns_records.push({ name: 'apex', id: apexRecord.id });
    console.log(`✅ Created apex A record (ID: ${apexRecord.id})`);

    // Step 2: Create www DNS record (CNAME to apex)
    console.log('📝 Creating DNS record for www.dirhaven.com...');
    const wwwRecord = await cfApi('POST', `/zones/${CF_ZONE_ID}/dns_records`, {
      type: 'CNAME',
      name: 'www',
      content: 'dirhaven.com',
      ttl: 1, // Auto
      proxied: true
    });
    createdResources.dns_records.push({ name: 'www', id: wwwRecord.id });
    console.log(`✅ Created www CNAME record (ID: ${wwwRecord.id})`);

    // Step 3: Create Page Rule for apex redirect
    console.log('📝 Creating Page Rule for dirhaven.com → app.dirhaven.com...');
    const apexRule = await cfApi('POST', `/zones/${CF_ZONE_ID}/pagerules`, {
      targets: [{ target: 'url', constraint: { operator: 'matches', value: 'dirhaven.com/*' } }],
      actions: [{ id: 'forwarding_url', value: { url: 'https://app.dirhaven.com/$1', status_code: 301 } }],
      priority: 1,
      status: 'active'
    });
    createdResources.page_rules.push({ name: 'apex-redirect', id: apexRule.id });
    console.log(`✅ Created apex redirect rule (ID: ${apexRule.id})`);

    // Step 4: Create Page Rule for www redirect
    console.log('📝 Creating Page Rule for www.dirhaven.com → app.dirhaven.com...');
    const wwwRule = await cfApi('POST', `/zones/${CF_ZONE_ID}/pagerules`, {
      targets: [{ target: 'url', constraint: { operator: 'matches', value: 'www.dirhaven.com/*' } }],
      actions: [{ id: 'forwarding_url', value: { url: 'https://app.dirhaven.com/$1', status_code: 301 } }],
      priority: 2,
      status: 'active'
    });
    createdResources.page_rules.push({ name: 'www-redirect', id: wwwRule.id });
    console.log(`✅ Created www redirect rule (ID: ${wwwRule.id})`);

    // Save rollback info
    fs.writeFileSync(logFile, JSON.stringify(createdResources, null, 2));
    console.log(`\n📋 Rollback info saved to: ${logFile}`);

    console.log('\n✨ Setup complete! Testing redirects in 10 seconds (DNS propagation)...\n');

    // Wait for propagation, then test
    await new Promise(r => setTimeout(r, 10000));

    console.log('🧪 Testing redirects:');
    const { exec } = require('child_process');
    exec('curl -sI https://dirhaven.com | head -5', (err, stdout) => {
      console.log('  dirhaven.com →', stdout.includes('301') ? '✅ 301 redirect' : '❌ Failed');
    });
    exec('curl -sI https://www.dirhaven.com | head -5', (err, stdout) => {
      console.log('  www.dirhaven.com →', stdout.includes('301') ? '✅ 301 redirect' : '❌ Failed');
    });

    console.log('\n🎉 DirHaven DNS fix complete!');
    console.log('   dirhaven.com → app.dirhaven.com');
    console.log('   www.dirhaven.com → app.dirhaven.com');

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    if (Object.keys(createdResources.dns_records).length + Object.keys(createdResources.page_rules).length > 0) {
      fs.writeFileSync(logFile, JSON.stringify(createdResources, null, 2));
      console.error(`⚠️  Partial setup completed. Rollback info in: ${logFile}`);
    }
    process.exit(1);
  }
}

// Rollback helper (if needed)
if (process.argv[2] === '--rollback' && process.argv[3]) {
  const rollbackFile = process.argv[3];
  if (!fs.existsSync(rollbackFile)) {
    console.error(`❌ Rollback file not found: ${rollbackFile}`);
    process.exit(1);
  }

  const resources = JSON.parse(fs.readFileSync(rollbackFile, 'utf8'));
  console.log('🔄 Rolling back DirHaven DNS changes...\n');

  (async () => {
    for (const rule of resources.page_rules) {
      console.log(`Deleting Page Rule: ${rule.name} (${rule.id})`);
      await cfApi('DELETE', `/zones/${resources.zone_id}/pagerules/${rule.id}`);
    }
    for (const record of resources.dns_records) {
      console.log(`Deleting DNS record: ${record.name} (${record.id})`);
      await cfApi('DELETE', `/zones/${resources.zone_id}/dns_records/${record.id}`);
    }
    console.log('\n✅ Rollback complete!');
  })();
} else {
  main();
}
