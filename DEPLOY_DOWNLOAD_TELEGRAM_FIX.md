# Deployment Guide: Download & Send to Telegram Fix

## Проблемы (исправлены)

1. ❌ **Скачивание блокировалось в Telegram** - показывало "Откройте приложение из Telegram Mini App"
2. ❌ **Send to Telegram получал 401 Unauthorized** - проблема с передачей initData
3. ❌ **Caption не содержал @Sheriff_AI_bot** - нужно добавить ссылку на бота

## Решение

### Frontend Changes

**1. `frontend/src/lib/telegram.ts`**
- Обновлена функция `downloadFile()`:
  - В Telegram: открывает URL во внешнем браузере через `openExternal()`
  - В браузере: скачивает через fetch + blob
  - Убрана блокировка для Telegram

**2. `frontend/src/pages/HairstyleStudio.tsx`**
- `handleDownload()`: убрана проверка `isTelegramWebApp()` - теперь работает везде
- `handleSendToTelegram()`: исправлен bot username на `@Sheriff_AI_bot`

### Backend Changes

**3. `web_app.py`**
- Обновлён caption в обоих send-to-telegram endpoints:
  - Добавлено: `🤖 @Sheriff_AI_bot`
  - Полный caption: `✂️ {style_title}\n\n💈 Сгенерировано в Sheriff Barbershop AI\n🤖 @Sheriff_AI_bot`

## Изменённые файлы

```
frontend/src/lib/telegram.ts          (downloadFile logic)
frontend/src/pages/HairstyleStudio.tsx (handleDownload, handleSendToTelegram)
web_app.py                             (caption with @Sheriff_AI_bot)
```

## Build Status

```
✅ TypeScript: No errors
✅ Build time: 4.26s
✅ All modules compiled successfully
```

## Deployment Commands

### 1. Local Build (Windows PowerShell)

```powershell
# Navigate to frontend
cd frontend

# Build production bundle
npm run build

# Create tarball
tar -czf dist.tgz -C dist .

# Upload to server
scp dist.tgz root@144.31.74.211:/tmp/
```

### 2. Server Deployment (SSH)

```bash
# SSH to server
ssh root@144.31.74.211

# Backup current dist
cd /opt/iabarber.sheriff/frontend
cp -r dist dist.backup.$(date +%Y%m%d_%H%M%S)

# Extract new dist
cd /tmp
tar -xzf dist.tgz -C /opt/iabarber.sheriff/frontend/dist/
rm dist.tgz

# Set permissions
cd /opt/iabarber.sheriff/frontend
chown -R www-data:www-data dist
find dist -type d -exec chmod 750 {} \;
find dist -type f -exec chmod 640 {} \;
chmod g+s dist

# Restart backend (для обновления caption)
systemctl restart barberai.service

# Reload Caddy
systemctl reload caddy

# Check status
systemctl status barberai.service
systemctl status caddy
```

### 3. Cache Bust (Important!)

```bash
# Update APP_VERSION in config.py
nano /opt/iabarber.sheriff/config.py
# Change: APP_VERSION = "20250101_4"

# Restart backend
systemctl restart barberai.service
```

## Verification

### 1. Test Download in Browser

```bash
# Open https://sheriff24.ru/ in Chrome/Firefox
# Generate hairstyle
# Click "Скачать"
# Expected: File downloads with watermark "Sheriff AI • Barbershop"
```

### 2. Test Download in Telegram Desktop

```bash
# Open https://t.me/Sheriff_AI_bot
# Send /start
# Click "Открыть приложение"
# Generate hairstyle
# Click "Скачать"
# Expected: Opens external browser, file downloads
```

### 3. Test Send to Telegram

```bash
# In Telegram Mini App
# Generate hairstyle
# Click "Сохранить в Telegram"
# Expected: Image sent to bot chat with caption:
#   ✂️ {style_title}
#   
#   💈 Сгенерировано в Sheriff Barbershop AI
#   🤖 @Sheriff_AI_bot
```

### 4. Test Send to Telegram in Browser

```bash
# Open https://sheriff24.ru/ in browser
# Generate hairstyle
# Click "Сохранить в Telegram"
# Expected: Error message + offer to open @Sheriff_AI_bot
```

### 5. Check Backend Logs

```bash
# Check for 401 errors (should be none)
journalctl -u barberai.service -n 100 | grep -i "401\|unauthorized"

# Check successful sends
journalctl -u barberai.service -n 100 | grep -i "sent to telegram"

# Check watermark
journalctl -u barberai.service -n 100 | grep -i "watermark"
```

## Technical Details

### Download Flow

**In Telegram Mini App:**
1. User clicks "Скачать"
2. `downloadFile()` detects Telegram WebApp
3. Calls `openExternal(downloadUrl)`
4. Opens external browser with download URL
5. Browser downloads file with watermark

**In Regular Browser:**
1. User clicks "Скачать"
2. `downloadFile()` fetches from `/api/generated/{id}/download`
3. Backend adds watermark
4. Returns image with `Content-Disposition: attachment`
5. Browser triggers download

### Send to Telegram Flow

**In Telegram Mini App:**
1. User clicks "Сохранить в Telegram"
2. Frontend checks `isTelegramWebApp()` and `getTelegramInitData()`
3. If valid: POST to `/api/generated/{id}/send-to-telegram`
4. Backend:
   - Verifies initData via `require_telegram_user` dependency
   - Gets image from repo
   - Adds watermark via `add_watermark_sheriff()`
   - Sends via Bot API `sendDocument`
   - Caption includes @Sheriff_AI_bot
5. User receives image in bot chat

**In Regular Browser:**
1. User clicks "Сохранить в Telegram"
2. Frontend detects no Telegram WebApp
3. Shows error + offers to open @Sheriff_AI_bot

### Watermark

- Text: "Sheriff AI • Barbershop"
- Position: Right bottom corner
- Style: White text on black semi-transparent background
- Quality: JPEG 95%

### Caption

```
✂️ {style_title}

💈 Сгенерировано в Sheriff Barbershop AI
🤖 @Sheriff_AI_bot
```

## Troubleshooting

### Download не работает в Telegram

```bash
# Check if openExternal is called
# In browser console (F12):
console.log(window.Telegram?.WebApp)

# Should show WebApp object in Telegram
```

### 401 Unauthorized при Send to Telegram

```bash
# Check initData is sent
# In browser console:
console.log(window.Telegram?.WebApp?.initData)

# Check backend logs
journalctl -u barberai.service -n 50 | grep -i "telegram auth"

# Verify TELEGRAM_TOKEN is set (don't print it!)
systemctl status barberai.service | grep -i "loaded"
```

### Watermark не появляется

```bash
# Check PIL/Pillow is installed
cd /opt/iabarber.sheriff
source .venv/bin/activate
python -c "from PIL import Image, ImageDraw, ImageFont; print('OK')"

# Check logs for watermark errors
journalctl -u barberai.service -n 100 | grep -i "watermark"
```

## Rollback

```bash
# Restore frontend
cd /opt/iabarber.sheriff/frontend
LATEST_BACKUP=$(ls -t dist.backup.* | head -1)
rm -rf dist
cp -r $LATEST_BACKUP dist
systemctl reload caddy

# Restore backend (if needed)
cd /opt/iabarber.sheriff
git checkout web_app.py
systemctl restart barberai.service
```

## Summary

✅ **Download** - работает везде (Telegram + Browser)
✅ **Send to Telegram** - правильная авторизация через initData
✅ **Watermark** - добавляется на download и send-to-telegram
✅ **Caption** - содержит @Sheriff_AI_bot
✅ **Bot username** - исправлен на @Sheriff_AI_bot

## Next Steps

1. Test on real devices (iOS/Android Telegram)
2. Monitor logs for any 401 errors
3. Verify watermark quality on different image sizes
4. Check caption formatting in Telegram
5. Consider adding analytics for download/send events
