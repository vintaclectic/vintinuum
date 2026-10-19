# DirHaven DNS Fix - Execution Checklist

**Task:** TTTMQNY  
**Date:** 2026-08-25  
**Agent:** helios-sec10 (seat-7)

---

## ✅ PRE-EXECUTION CHECKLIST

- [ ] Get Cloudflare API Token with permissions:
  - Zone.DNS (Edit)
  - Zone.Page Rules (Edit)
  - Get from: https://dash.cloudflare.com/profile/api-tokens

- [ ] Get Cloudflare Zone ID for dirhaven.com
  - Get from: Cloudflare dashboard → dirhaven.com → Overview → API section

- [ ] Add credentials to `/home/vinta/vintinuum-api/.env`:
  ```bash
  CF_API_TOKEN=your_token_here
  CF_ZONE_ID_DIRHAVEN=your_zone_id_here
  ```

---

## 🚀 EXECUTION

```bash
# Run the automated fix
cd /home/vinta/.council-worktrees/Vintinuum-seat-7/scripts
node fix-dirhaven-dns.js
```

**What it does:**
1. Creates DNS A record for dirhaven.com (apex) → 192.0.2.1 (dummy, proxied)
2. Creates DNS CNAME for www.dirhaven.com → dirhaven.com (proxied)
3. Creates Page Rule: `dirhaven.com/*` → 301 redirect to `app.dirhaven.com/$1`
4. Creates Page Rule: `www.dirhaven.com/*` → 301 redirect to `app.dirhaven.com/$1`
5. Logs all resource IDs to `/tmp/dirhaven-dns-fix-<timestamp>.json`
6. Tests redirects after 10s propagation delay

**Expected output:**
```
✅ Created apex A record (ID: ...)
✅ Created www CNAME record (ID: ...)
✅ Created apex redirect rule (ID: ...)
✅ Created www redirect rule (ID: ...)
📋 Rollback info saved to: /tmp/dirhaven-dns-fix-<timestamp>.json
```

---

## 🧪 POST-EXECUTION VERIFICATION

```bash
# Test apex redirect
curl -I https://dirhaven.com
# Expected: HTTP/2 301, Location: https://app.dirhaven.com/

# Test www redirect
curl -I https://www.dirhaven.com
# Expected: HTTP/2 301, Location: https://app.dirhaven.com/

# Test app (should still work)
curl -I https://app.dirhaven.com
# Expected: HTTP/2 200
```

**In browser:**
- Visit https://dirhaven.com → should redirect to https://app.dirhaven.com
- Visit https://www.dirhaven.com → should redirect to https://app.dirhaven.com
- Visit https://app.dirhaven.com → should load normally

---

## 🔄 ROLLBACK (if needed)

```bash
# Find the rollback file
ls -t /tmp/dirhaven-dns-fix-*.json | head -1

# Run rollback
./rollback-dirhaven-dns.sh /tmp/dirhaven-dns-fix-<timestamp>.json
```

**What it does:**
- Deletes both Page Rules (redirects stop immediately)
- Deletes both DNS records (apex + www go back to non-resolving)
- Takes <10 seconds

---

## 📋 FILES CREATED

- `/home/vinta/.claude/council-loop/state/docs/TTTMQNY-dirhaven-dns-fix.md` - Full setup guide
- `/home/vinta/.council-worktrees/Vintinuum-seat-7/scripts/fix-dirhaven-dns.js` - Automation script
- `/home/vinta/.council-worktrees/Vintinuum-seat-7/scripts/rollback-dirhaven-dns.sh` - Quick rollback
- `/home/vinta/.council-worktrees/Vintinuum-seat-7/scripts/DIRHAVEN-DNS-CHECKLIST.md` - This file

---

## ⚠️ NOTES

- Redirects use 301 (permanent) - search engines will update indexes
- Dummy IP (192.0.2.1) is from RFC 5737 documentation range - safe, never routed
- Cloudflare's proxying (orange cloud) handles the redirect via Page Rules
- DNS propagation is instant (proxied records), Page Rules active immediately
- Rollback is non-destructive - can re-apply anytime

---

## 🎯 SUCCESS CRITERIA

✅ `dirhaven.com` resolves and redirects to `app.dirhaven.com`  
✅ `www.dirhaven.com` resolves and redirects to `app.dirhaven.com`  
✅ `app.dirhaven.com` continues working normally  
✅ All redirects use 301 status  
✅ Rollback info logged for reversibility  
