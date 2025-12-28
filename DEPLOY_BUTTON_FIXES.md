# Deployment Guide: Button Fixes (Download, Send to Telegram, Booking)

## Changes Summary

### 1. Created Telegram Utility Library
**File**: `frontend/src/lib/telegram.ts`

**Functions**:
- `getWebApp()` - Get Telegram WebApp instance or null
- `isTelegramWebApp()` - Check if running in Telegram Mini App
- `openExternal(url)` - Open URL (uses WebApp.openLink in Telegram, window.open in browser)
- `downloadFile(url, filename)` - Download file (fetch + blob, fallback to openExternal)
- `getTelegramInitData()` - Get initData for API auth
- `getTelegramUser()` - Get Telegram user info

### 2. Fixed HairstyleStudio Buttons
**File**: `frontend/src/pages/HairstyleStudio.tsx`

**Download Button**:
- In Telegram: Shows toast to use "Save to Telegram" button
- In Browser: Downloads via `/api/generated/{id}/download` endpoint (with watermark)
- Uses `downloadFile()` utility for proper handling

**Send to Telegram Button**:
- Checks if running in Telegram with valid initData
- If not in Telegram: Shows error + offers to open bot (https://t.me/sheriff_barber_bot)
- If in Telegram: Calls `/api/generated/{id}/send-to-telegram` endpoint
- Backend sends image with watermark via Bot API

### 3. Fixed Promotions Page Booking Button
**File**: `frontend/src/pages/PromotionsPage.tsx`

**Changes**:
- Added `bookingUrl` field to Promo interface
- Added `BOOKING_URL` constant: `https://n1689603.yclients.com/`
- "Записаться" button now calls `openExternal(bookingUrl)`
- Works in both Telegram (WebApp.openLink) and browser (window.open)

## Build Verification

```powershell
# TypeScript compilation: ✅ No errors
# Build time: 11.90s
# All files compiled successfully
```

## Deployment Commands

### 1. Local Build (Windows PowerShell)

```powershell
# Navigate to frontend
cd frontend

# Build production bundle
npm run build

# Create tarball for deployment
tar -czf dist.tgz -C dist .

# Alternative: Create zip
Compress-Archive -Path dist/* -DestinationPath dist.zip
```

### 2. Upload to Server

```powershell
# Upload tarball
scp frontend/dist.tgz root@144.31.74.211:/tmp/

# Or upload zip
scp frontend/dist.zip root@144.31.74.211:/tmp/
```

### 3. Server Deployment (SSH to server)

```bash
# SSH to server
ssh root@144.31.74.211

# Navigate to project
cd /opt/iabarber.sheriff/frontend

# Backup current dist
cp -r dist dist.backup.$(date +%Y%m%d_%H%M%S)

# Extract new dist
cd /tmp
tar -xzf dist.tgz -C /opt/iabarber.sheriff/frontend/dist/

# Or if using zip
unzip -o dist.zip -d /opt/iabarber.sheriff/frontend/dist/

# Set proper permissions
cd /opt/iabarber.sheriff/frontend
chown -R www-data:www-data dist
find dist -type d -exec chmod 750 {} \;
find dist -type f -exec chmod 640 {} \;
chmod g+s dist

# Clean up
rm /tmp/dist.tgz  # or dist.zip

# Reload Caddy (if needed)
systemctl reload caddy
```

### 4. Cache Bust (Important!)

Update `APP_VERSION` in `config.py` to force Telegram cache refresh:

```python
# config.py
APP_VERSION = "20250101_3"  # Increment version
```

Then restart backend:

```bash
systemctl restart barberai.service
systemctl status barberai.service
```

## Verification

### 1. Test in Browser

```bash
# Test main page
curl -I https://sheriff24.ru/

# Test download endpoint (should return image with watermark)
curl -I https://sheriff24.ru/api/generated/test_id/download
```

### 2. Test in Telegram Mini App

1. Open Telegram bot: https://t.me/sheriff_barber_bot
2. Send `/start`
3. Click "Открыть приложение" (should include `?v=20250101_3`)
4. Generate a hairstyle
5. Test buttons:
   - **Download**: Should show toast "Используйте кнопку 'Сохранить в Telegram' ниже"
   - **Save to Telegram**: Should send image to bot chat with watermark
6. Navigate to "Акции" tab
7. Click "Записаться" button: Should open Yclients booking page

### 3. Test in Regular Browser

1. Open https://sheriff24.ru/ in Chrome/Firefox
2. Generate a hairstyle
3. Test buttons:
   - **Download**: Should download image with watermark (filename: SheriffAI_YYYYMMDD_HHMM.jpg)
   - **Save to Telegram**: Should show error + offer to open bot
4. Navigate to "Акции" tab
5. Click "Записаться" button: Should open Yclients in new tab

### 4. Check Logs

```bash
# Backend logs
journalctl -u barberai.service --no-pager -n 100 | grep -i "send-to-telegram\|download"

# Caddy logs
journalctl -u caddy --no-pager -n 50
```

## Technical Details

### Download Flow (Browser)
1. User clicks "Скачать"
2. Frontend calls `downloadFile(url, filename)`
3. `downloadFile()` fetches from `/api/generated/{id}/download`
4. Backend adds watermark via `add_watermark_sheriff()`
5. Returns image with `Content-Disposition: attachment`
6. Browser triggers download

### Send to Telegram Flow
1. User clicks "Сохранить в Telegram"
2. Frontend checks `isTelegramWebApp()` and `getTelegramInitData()`
3. If valid: POST to `/api/generated/{id}/send-to-telegram`
4. Backend:
   - Verifies Telegram auth (initData)
   - Gets image from repo
   - Adds watermark
   - Sends via Bot API `sendDocument`
5. User receives image in bot chat

### Booking Flow
1. User clicks "Записаться" in Promotions
2. Frontend calls `openExternal(BOOKING_URL)`
3. In Telegram: Uses `WebApp.openLink()` (opens in external browser)
4. In Browser: Uses `window.open()` (opens in new tab)

## Files Changed

- `frontend/src/lib/telegram.ts` (new)
- `frontend/src/pages/HairstyleStudio.tsx` (updated download + send-to-telegram handlers)
- `frontend/src/pages/PromotionsPage.tsx` (updated booking button)

## Rollback (if needed)

```bash
# Restore from backup
cd /opt/iabarber.sheriff/frontend
LATEST_BACKUP=$(ls -t dist.backup.* | head -1)
rm -rf dist
cp -r $LATEST_BACKUP dist

# Reload Caddy
systemctl reload caddy
```

## Notes

- Bot username: `sheriff_barber_bot` (https://t.me/sheriff_barber_bot)
- Booking URL: `https://n1689603.yclients.com/`
- Download endpoint adds watermark: "Sheriff AI • Barbershop"
- Telegram send-to-telegram endpoint requires valid initData
- All external links use `openExternal()` for proper handling
- File permissions: dirs 750, files 640, group www-data, setgid on dirs

## Next Steps

1. Test all buttons on real devices (iOS/Android Telegram + browsers)
2. Verify watermark appears correctly on downloaded images
3. Check Telegram bot receives images properly
4. Monitor error logs for any issues
5. Consider adding analytics for button clicks
