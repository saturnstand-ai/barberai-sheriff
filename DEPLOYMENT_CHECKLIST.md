# Deployment Checklist - UX Improvements

## Pre-Deployment Verification ✅

- [x] Frontend builds successfully (`npm run build`)
- [x] Backend compiles (`python -m py_compile web_app.py`)
- [x] APP_VERSION updated to `20250101_4`
- [x] All TypeScript errors resolved
- [x] New endpoint `/api/telegram/download-to-chat` added
- [x] "В Telegram" button removed from UI
- [x] Long-press detection implemented (200ms threshold)
- [x] Scroll fix applied (`touch-action: pan-y`)
- [x] Download logic updated to send to Telegram chat
- [x] Deployment script created
- [x] Documentation complete

## Deployment Steps

### 1. Review Changes
```bash
# Check what files changed
git status

# Review diffs
git diff frontend/src/components/ResultComparison.tsx
git diff frontend/src/lib/telegram.ts
git diff frontend/src/pages/HairstyleStudio.tsx
git diff web_app.py
git diff config.py
```

### 2. Run Deployment Script
```bash
# Make script executable (Linux/Mac)
chmod +x deploy_ux_improvements.sh

# Run deployment
./deploy_ux_improvements.sh

# Or on Windows with Git Bash
bash deploy_ux_improvements.sh
```

### 3. Monitor Deployment
Watch the script output for:
- ✓ Frontend build success
- ✓ Archive creation
- ✓ Upload to server
- ✓ Service restart
- ✓ Verification

### 4. Post-Deployment Verification

#### On Server
```bash
# SSH to server
ssh root@144.31.74.211

# Check service status
systemctl status barberai.service

# Check recent logs
journalctl -u barberai.service -n 50 --no-pager

# Verify new endpoint exists
grep -n "download-to-chat" /opt/iabarber.sheriff/web_app.py

# Check APP_VERSION
grep "APP_VERSION" /opt/iabarber.sheriff/config.py
```

#### Test in Browser
1. Open https://sheriff24.ru
2. Open DevTools (F12) → Network tab
3. Generate a hairstyle
4. Check that frontend assets load with new hash
5. Verify no console errors

#### Test in Telegram (CRITICAL)
1. Open Telegram on mobile device
2. Find @Sheriff_AI_bot
3. Start app
4. Generate a hairstyle
5. **Test Download:**
   - Click "Скачать"
   - Verify toast: "Файл отправлен в Telegram"
   - Check bot chat - file should appear
   - Verify watermark on image
6. **Test Scroll:**
   - Try scrolling on result page
   - Should work smoothly
7. **Test Long-Press:**
   - Tap and hold image for 200ms
   - Original should appear
   - Release - result should return
8. **Test UI:**
   - Verify NO "В Telegram" button
   - Only "Скачать" and "Попробовать ещё" visible

## Rollback Procedure (If Needed)

If critical issues occur:

```bash
# SSH to server
ssh root@144.31.74.211

# Find backup
ls -lt /opt/iabarber.sheriff_backup_*.tgz | head -1

# Extract backup (replace TIMESTAMP with actual value)
cd /opt/iabarber.sheriff
tar -xzf /opt/iabarber.sheriff_backup_TIMESTAMP.tgz

# Restart service
systemctl restart barberai.service

# Verify
systemctl status barberai.service
journalctl -u barberai.service -n 20
```

## Success Criteria

- [ ] Service running without errors
- [ ] Frontend loads with new version
- [ ] Download sends file to Telegram chat (not browser)
- [ ] Scroll works on result page
- [ ] Long-press shows original after 200ms
- [ ] No "В Telegram" button visible
- [ ] No 401 errors in logs
- [ ] No console errors in browser

## Monitoring (First 24 Hours)

### Check Logs Regularly
```bash
# Watch logs in real-time
ssh root@144.31.74.211 'journalctl -u barberai.service -f'

# Look for:
# - [download-to-chat] entries
# - Any 401/500 errors
# - User activity patterns
```

### Key Metrics
- Error rate on new endpoint
- Download success rate
- User feedback
- Support tickets

## Known Issues & Workarounds

### Issue: Dual-view download doesn't send to Telegram
**Cause:** Dual-view results don't have `generatedImageId` yet  
**Workaround:** Falls back to blob/external download  
**Future Fix:** Store dual-view image IDs

### Issue: Offline download fails
**Cause:** API call requires network  
**Workaround:** Error message shown, user can retry  
**Future Fix:** Implement offline caching

## Contact & Support

**Logs Location:** `/opt/iabarber.sheriff/logs/`  
**Service Name:** `barberai.service`  
**Server:** `root@144.31.74.211`  
**Domain:** `https://sheriff24.ru`

**For Issues:**
1. Check logs: `journalctl -u barberai.service -n 100`
2. Check service: `systemctl status barberai.service`
3. Check disk space: `df -h`
4. Check memory: `free -h`

## Completion

After successful deployment and testing:

- [ ] Update project documentation
- [ ] Notify team of changes
- [ ] Monitor for 24 hours
- [ ] Collect user feedback
- [ ] Plan next improvements

---

**Deployment Date:** _____________  
**Deployed By:** _____________  
**Verified By:** _____________  
**Status:** ⬜ Pending / ⬜ In Progress / ⬜ Complete / ⬜ Rolled Back
