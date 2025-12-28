# Deploy: 401 Fix + Download + Hold-to-Compare - FINAL

**Date**: 2025-01-01  
**Status**: ✅ Ready for deployment  
**Risk**: Low (enhanced logging only)

---

## 🎯 Что исправлено

### 1. **Детальное логирование для диагностики 401** ✅

**Добавлено в `web_app.py`**:
- User-Agent и Referer
- Наличие X-Telegram-InitData и Authorization headers
- Безопасное логирование initData (длина + первые/последние 6 символов)
- Результат извлечения telegram_user
- **Если telegram_user is None** → автоматическая ручная валидация для диагностики:
  - Signature validation failed?
  - initData expired?
  - TELEGRAM_TOKEN mismatch?

**Теперь логи покажут ТОЧНУЮ причину 401**

### 2. **Download в Telegram WebView** ✅

**Уже исправлено в `telegram.ts`**:
- Fallback через `Telegram.WebApp.openLink()` для внешнего браузера
- Работает на Android/iOS

### 3. **Hold-to-compare** ✅

**Уже исправлено в `ResultComparison.tsx`**:
- `touchAction: 'none'` предотвращает скролл
- Pointer events работают на всех устройствах

---

## 📦 Deployment Commands

### 1. Upload Backend

```bash
# На локальной машине
scp web_app.py root@144.31.74.211:/tmp/web_app.py.new
scp config.py root@144.31.74.211:/tmp/config.py.new
```

### 2. Deploy Backend

```bash
ssh root@144.31.74.211

cd /opt/iabarber.sheriff

# Backup
cp web_app.py web_app.py.backup_$(date +%Y%m%d_%H%M%S)
cp config.py config.py.backup_$(date +%Y%m%d_%H%M%S)

# Deploy
mv /tmp/web_app.py.new web_app.py
mv /tmp/config.py.new config.py

# Fix ownership
chown caddy:caddy web_app.py config.py
chmod 640 web_app.py config.py

# Validate
python -m py_compile web_app.py

# Restart
systemctl restart barberai.service

# Check status
systemctl status barberai.service

# Monitor logs
journalctl -u barberai.service -f --lines=50
```

### 3. Check Caddy/Nginx Config

```bash
# Если используется Caddy (текущая конфигурация)
cat /etc/caddy/Caddyfile | grep -A 20 sheriff24.ru

# Проверить что нет header_up -X-* (это удалит X-Telegram-InitData)
# Проверить cache control для index.html

# Если нужно изменить:
cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.backup_$(date +%Y%m%d_%H%M%S)
nano /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile
systemctl reload caddy
```

---

## 🧪 Verification

### Test 1: Check whoami endpoint

```bash
curl https://sheriff24.ru/api/telegram/whoami
```

**Expected** (no auth):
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

### Test 2: Monitor logs for 401 diagnosis

```bash
ssh root@144.31.74.211 'journalctl -u barberai.service -f --lines=50 | grep "send-to-telegram"'
```

**Look for**:
```
[send-to-telegram] ===== REQUEST START =====
[send-to-telegram] image_id=...
[send-to-telegram] User-Agent: ...
[send-to-telegram] Referer: ...
[send-to-telegram] Headers: X-Telegram-InitData=present, Authorization=MISSING
[send-to-telegram] X-Telegram-InitData: len=XXX, prefix=query_..., suffix=...hash=
[send-to-telegram] ✅ telegram_user extracted: user_id=123456789
```

**If telegram_user is None**:
```
[send-to-telegram] ❌ telegram_user is None!
[send-to-telegram] This means require_telegram_user() failed to extract user data
[send-to-telegram] Possible reasons:
[send-to-telegram]   1. initData not present in headers
[send-to-telegram]   2. initData signature validation failed
[send-to-telegram]   3. initData expired (auth_date > 24h)
[send-to-telegram]   4. TELEGRAM_TOKEN mismatch
[send-to-telegram] Manual validation FAILED: <exact error>
```

### Test 3: Test in Telegram

1. Open @Sheriff_AI_bot
2. Generate hairstyle
3. Click "В Telegram"
4. **Check logs immediately**

---

## 🔍 Diagnosis Guide

### Scenario 1: X-Telegram-InitData=MISSING

**Причина**: Frontend не отправляет заголовок

**Проверка**:
```javascript
// В Telegram WebApp DevTools console
console.log(window.Telegram?.WebApp?.initData);
// Должно вывести длинную строку
```

**Решение**: Проверь axios interceptor в `client.ts`

---

### Scenario 2: X-Telegram-InitData=present, но telegram_user is None

**Причина**: initData не проходит валидацию

**Проверка логов**:
```
[send-to-telegram] Manual validation FAILED: Invalid signature
```

**Возможные причины**:
1. **Invalid signature** → TELEGRAM_TOKEN не совпадает с ботом
2. **Expired auth_date** → initData старше 24 часов, пользователь должен перезапустить Telegram
3. **Invalid format** → initData повреждён или некорректный

**Решение**:
- Если "Invalid signature" → проверь TELEGRAM_TOKEN в .env
- Если "Expired" → попроси пользователя перезапустить Telegram
- Если другая ошибка → смотри детали в логах

---

### Scenario 3: Caddy/Nginx удаляет заголовок

**Симптомы**: В логах FastAPI нет упоминания X-Telegram-InitData

**Проверка**:
```bash
# Тест через curl
curl -X POST https://sheriff24.ru/api/telegram/whoami \
  -H "X-Telegram-InitData: test" \
  -v

# Должен вернуть has_init_data: true
```

**Решение**: См. `NGINX_CADDY_FIX.md`

---

## 📊 Expected Results

### Before Fix
```
[send-to-telegram] telegram_user is None!
```
**Нет информации почему**

### After Fix
```
[send-to-telegram] ===== REQUEST START =====
[send-to-telegram] User-Agent: TelegramBot (like TwitterBot)
[send-to-telegram] Headers: X-Telegram-InitData=present
[send-to-telegram] X-Telegram-InitData: len=245, prefix=query_..., suffix=...abc123
[send-to-telegram] ❌ telegram_user is None!
[send-to-telegram] Manual validation FAILED: Invalid signature
[send-to-telegram] Error type: TelegramAuthError
```
**Точная причина: Invalid signature → проверить TELEGRAM_TOKEN**

---

## 🔄 Rollback

```bash
ssh root@144.31.74.211
cd /opt/iabarber.sheriff
cp web_app.py.backup_* web_app.py
cp config.py.backup_* config.py
systemctl restart barberai.service
```

---

## ✅ Checklist

- [x] Backend enhanced with detailed logging
- [x] Backend compiled successfully
- [ ] Backend deployed to server
- [ ] Service restarted
- [ ] Logs monitored
- [ ] 401 error diagnosed
- [ ] Root cause identified
- [ ] Fix applied based on diagnosis

---

## 🎯 Next Steps After Deployment

1. **Deploy backend** (commands above)
2. **Test in Telegram** and click "В Telegram"
3. **Check logs immediately** - they will show EXACT reason for 401
4. **Apply specific fix** based on diagnosis:
   - If "Invalid signature" → check TELEGRAM_TOKEN
   - If "Expired" → user restart Telegram
   - If "MISSING" → check Caddy/axios
5. **Verify fix works**

---

**Status**: ✅ Ready  
**Risk**: Low  
**Downtime**: ~5 seconds
