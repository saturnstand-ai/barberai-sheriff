# FINAL FIX: 401 + Download + Hold-to-Compare

**Date**: 2025-01-01  
**Status**: ✅ Ready for deployment

---

## 🎯 ROOT CAUSE ANALYSIS

### 1) 401 Unauthorized на "В Telegram"

**ROOT CAUSE**: `TELEGRAM_AUTH_REQUIRED` по умолчанию был `"false"`.

Когда `TELEGRAM_AUTH_REQUIRED=false`:
- `require_telegram_user()` возвращает `None` (dev mode)
- Endpoint проверяет `if not telegram_user: raise 401`
- **Результат**: 401 даже когда initData приходит корректно

**FIX**: Изменён default на `"true"` в `config.py`:
```python
TELEGRAM_AUTH_REQUIRED: bool = os.getenv("TELEGRAM_AUTH_REQUIRED", "true").lower() == "true"
```

### 2) Download не работает в Telegram Android WebView

**ROOT CAUSE**: `blob + a.download` не работает в Telegram WebView на Android.

**FIX**: Для Telegram WebView сразу используем `openLink()`:
```typescript
if (inTelegram && webApp.openLink) {
  webApp.openLink(url, { try_instant_view: false });
  return 'external';
}
```

### 3) Hold-to-compare не работает в single view

**ROOT CAUSE**: В single view режиме **НЕ БЫЛО overlay div** с pointer events.

**FIX**: Добавлен overlay с pointer events + badge ДО/ПОСЛЕ:
```tsx
{originalImage && (
  <div
    className="absolute inset-0 z-10 cursor-pointer"
    style={{ touchAction: 'none' }}
    onPointerDown={() => setShowOriginal(true)}
    onPointerUp={() => setShowOriginal(false)}
    onPointerLeave={() => setShowOriginal(false)}
    onPointerCancel={() => setShowOriginal(false)}
  />
)}
```

---

## 📦 FILES CHANGED

1. **config.py** - `TELEGRAM_AUTH_REQUIRED` default changed to `"true"`
2. **frontend/src/lib/telegram.ts** - Download: Telegram → openLink immediately
3. **frontend/src/components/ResultComparison.tsx** - Added overlay for single view

---

## 🚀 DEPLOYMENT

### Step 1: Upload files

```bash
# На локальной машине
scp config.py root@144.31.74.211:/tmp/config.py.new
scp web_app.py root@144.31.74.211:/tmp/web_app.py.new

# Frontend
cd frontend/dist
tar -czf dist.tgz *
scp dist.tgz root@144.31.74.211:/tmp/
cd ../..
```

### Step 2: Deploy on server

```bash
ssh root@144.31.74.211

cd /opt/iabarber.sheriff

# Backup
cp config.py config.py.backup_$(date +%Y%m%d_%H%M%S)
cp web_app.py web_app.py.backup_$(date +%Y%m%d_%H%M%S)
cd frontend && rm -rf dist.backup && mv dist dist.backup && cd ..

# Deploy backend
mv /tmp/config.py.new config.py
mv /tmp/web_app.py.new web_app.py
chown caddy:caddy config.py web_app.py
chmod 640 config.py web_app.py

# Deploy frontend
cd frontend
mkdir -p dist && cd dist
tar -xzf /tmp/dist.tgz
cd ..
chown -R caddy:caddy dist
find dist -type d -exec chmod 750 {} \;
find dist -type f -exec chmod 640 {} \;

# Cleanup
rm /tmp/dist.tgz

# Restart
systemctl restart barberai.service

# Check
systemctl status barberai.service
journalctl -u barberai.service -f --lines=30
```

---

## 🧪 VERIFICATION

### Test 1: whoami endpoint

```bash
curl https://sheriff24.ru/api/telegram/whoami
```

**Expected** (auth_required should be TRUE now):
```json
{
  "ok": false,
  "in_telegram": false,
  "has_init_data": false,
  "user_id": null,
  "source": null,
  "auth_required": true
}
```

### Test 2: In Telegram

1. Open @Sheriff_AI_bot
2. Generate hairstyle
3. Click "В Telegram" → should send image to chat
4. Click "Скачать" → should open external browser
5. Hold image → should show original with "ДО" badge

### Test 3: Check logs

```bash
journalctl -u barberai.service -f | grep "send-to-telegram"
```

**Expected**:
```
[send-to-telegram] ✅ telegram_user extracted: user_id=123456789
```

---

## 🔄 ROLLBACK

```bash
ssh root@144.31.74.211
cd /opt/iabarber.sheriff
cp config.py.backup_* config.py
cp web_app.py.backup_* web_app.py
cd frontend && rm -rf dist && mv dist.backup dist
systemctl restart barberai.service
```

---

## ✅ CHECKLIST

- [x] Root cause identified for all 3 issues
- [x] config.py fixed (TELEGRAM_AUTH_REQUIRED default = true)
- [x] telegram.ts fixed (Telegram → openLink immediately)
- [x] ResultComparison.tsx fixed (overlay for single view)
- [x] Frontend built successfully
- [x] Backend compiled successfully
- [ ] Deployed to server
- [ ] Verified in Telegram

---

**Risk**: Low  
**Downtime**: ~5 seconds (service restart)
