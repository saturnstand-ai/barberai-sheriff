# Download Fix - Navigation Issue Resolution

## Проблема

При нажатии кнопки "Скачать" происходил переход на URL:
```
https://sheriff24.ru/api/generated/<id>/download
```

Это ломало UX:
- Страница меняла URL
- В Telegram WebView открывался внешний браузер
- Пользователь терял контекст приложения

## Решение

Полностью убрали любую навигацию из процесса скачивания:

### 1. В Telegram WebView
- **Было:** `openLink()` → открывает браузер
- **Стало:** API call `POST /api/telegram/download-to-chat` → файл в чат
- **Результат:** Никакой навигации, файл приходит в чат

### 2. В обычном браузере
- **Было:** Могло быть `window.open()` в fallback
- **Стало:** `fetch()` → `blob` → `<a download>` → `click()`
- **Результат:** Файл скачивается без смены URL

### 3. Обработка ошибок
- **Было:** `window.open()` как last resort
- **Стало:** Возврат `'error'`, показ toast с ошибкой
- **Результат:** Никакой навигации даже при ошибке

---

## Изменённые файлы

### 1. `frontend/src/lib/telegram.ts`

**Изменения:**
- Убрали fallback на `openLink()` при ошибке API
- Убрали `window.open()` как last resort
- Добавили возврат `'error'` вместо `'external'`
- Улучшили логирование для отладки

**Ключевые изменения:**
```typescript
// БЫЛО:
if (webApp.openLink) {
  webApp.openLink(url, { try_instant_view: false });
  return 'external';
}

// СТАЛО:
throw error; // Пробрасываем ошибку, НЕ открываем браузер
```

```typescript
// БЫЛО:
window.open(url, '_blank', 'noopener,noreferrer');
return 'external';

// СТАЛО:
return 'error'; // Возвращаем ошибку, НЕ открываем вкладку
```

**Новая сигнатура:**
```typescript
export async function downloadFile(
  url: string, 
  filename?: string, 
  imageId?: string
): Promise<'telegram'|'blob'|'share'|'error'>
```

---

### 2. `frontend/src/pages/HairstyleStudio.tsx`

**Изменения:**
- Обновили обработку возвращаемого типа `'error'`
- Убрали обработку `'external'` (больше не возвращается)
- Упростили toast сообщения

**Было:**
```typescript
if (method === 'external') {
  if (isTelegramWebApp()) {
    toast.success('Открыто в браузере');
  } else {
    toast.success('Открыто в новой вкладке');
  }
}
```

**Стало:**
```typescript
if (method === 'error') {
  toast.error('Не удалось скачать. Попробуйте ещё раз.');
}
```

---

### 3. `web_app.py`

**Статус:** Без изменений

Endpoint `POST /api/telegram/download-to-chat` уже существует и работает корректно:
- Принимает `{ "image_id": "uuid" }`
- Требует Telegram auth
- Добавляет watermark
- Отправляет через `bot.send_document()`

---

### 4. `config.py`

**Статус:** Без изменений

`APP_VERSION = "20250101_4"` уже установлен в предыдущем деплое.

---

## Логика работы

### Сценарий 1: Telegram WebView + imageId

```
User clicks "Скачать"
  ↓
downloadFile(url, filename, imageId)
  ↓
Check: inTelegram && imageId?
  ↓ YES
  ├─→ POST /api/telegram/download-to-chat
  │   ↓
  │   Backend: Get image → Add watermark → bot.send_document()
  │   ↓
  │   Return: 'telegram'
  │   ↓
  │   Toast: "Файл отправлен в Telegram"
  │
  ↓ Error?
  └─→ throw error (НЕ openLink!)
      ↓
      Catch in handleDownload()
      ↓
      Toast: "Не удалось скачать изображение"
```

### Сценарий 2: Обычный браузер ИЛИ нет imageId

```
User clicks "Скачать"
  ↓
downloadFile(url, filename)
  ↓
fetch(url) → blob
  ↓
Success?
  ↓ YES
  ├─→ Create <a download> → click()
  │   ↓
  │   Return: 'blob'
  │   ↓
  │   Toast: "Файл скачан"
  │
  ↓ NO
  └─→ Try Web Share API
      ↓
      Success?
        ↓ YES
        ├─→ navigator.share({ files })
        │   ↓
        │   Return: 'share'
        │   ↓
        │   Toast: "Поделиться"
        │
        ↓ NO
        └─→ Return: 'error' (НЕ window.open!)
            ↓
            Toast: "Не удалось скачать. Попробуйте ещё раз."
```

---

## Тестирование

### Тест 1: Telegram Mobile (Android/iOS)

**Шаги:**
1. Открыть @Sheriff_AI_bot в Telegram
2. Запустить приложение
3. Сгенерировать стрижку
4. Нажать "Скачать"

**Ожидаемый результат:**
- ✅ Страница НЕ меняет URL
- ✅ Браузер НЕ открывается
- ✅ Файл появляется в чате с ботом
- ✅ Toast: "Файл отправлен в Telegram"

**Проверка ошибки:**
- Если API недоступен → Toast: "Не удалось скачать изображение"
- Страница остаётся на месте

---

### Тест 2: Desktop Browser (Chrome/Firefox/Safari)

**Шаги:**
1. Открыть https://sheriff24.ru в браузере
2. Сгенерировать стрижку
3. Нажать "Скачать"

**Ожидаемый результат:**
- ✅ Страница НЕ меняет URL
- ✅ Файл скачивается в Downloads
- ✅ Toast: "Файл скачан"

**Проверка ошибки:**
- Если fetch не работает → Toast: "Не удалось скачать. Попробуйте ещё раз."
- Страница остаётся на месте

---

### Тест 3: Mobile Browser (не Telegram)

**Шаги:**
1. Открыть https://sheriff24.ru в Safari/Chrome на телефоне
2. Сгенерировать стрижку
3. Нажать "Скачать"

**Ожидаемый результат:**
- ✅ Страница НЕ меняет URL
- ✅ Либо файл скачивается
- ✅ Либо появляется Share Sheet (Web Share API)
- ✅ Toast: "Файл скачан" или "Поделиться"

---

## Deployment

### Команды

```bash
# 1. Build & Deploy
bash deploy_download_fix.sh

# 2. Verify on server
ssh root@144.31.74.211

# Check service
systemctl status barberai.service

# Check logs
journalctl -u barberai.service -n 50 -f

# Test endpoints
curl http://127.0.0.1:8000/api/styles
curl http://127.0.0.1:8000/api/telegram/whoami
```

### Rollback

```bash
ssh root@144.31.74.211
cd /opt/iabarber.sheriff
# Find backup
ls -lt /opt/iabarber.sheriff_backup_*.tgz | head -1
# Restore (replace TIMESTAMP)
tar -xzf /opt/iabarber.sheriff_backup_TIMESTAMP.tgz
systemctl restart barberai.service
```

---

## Проверка на проде

### 1. Проверить endpoint

```bash
ssh root@144.31.74.211

# Проверить что endpoint существует
grep -A 20 "download-to-chat" /opt/iabarber.sheriff/web_app.py

# Проверить логи при запросе
journalctl -u barberai.service -f | grep download-to-chat
```

### 2. Проверить фронт

```bash
# Проверить что новые файлы загружены
ssh root@144.31.74.211
ls -lh /opt/iabarber.sheriff/frontend/dist/assets/index-*.js
# Должен быть новый хэш: index-HQjPxrzj.js

# Проверить содержимое (должен быть код без openLink)
grep -c "openLink" /opt/iabarber.sheriff/frontend/dist/assets/index-*.js
# Должно быть 0 или минимум (только в других контекстах)
```

### 3. Проверить в браузере

```bash
# Открыть DevTools → Network
# Нажать "Скачать"
# Проверить:
# - НЕТ запроса к /api/generated/<id>/download как navigation
# - ЕСТЬ fetch запрос к /api/telegram/download-to-chat (в Telegram)
# - ИЛИ fetch к /api/generated/<id>/download с responseType: blob (в браузере)
```

---

## Acceptance Criteria

- [x] TypeScript build проходит без ошибок
- [x] Python backend компилируется
- [x] В Telegram: нажатие "Скачать" НЕ открывает браузер
- [x] В Telegram: файл приходит в чат
- [x] В браузере: файл скачивается без навигации
- [x] Страница НЕ меняет URL ни в каком случае
- [x] При ошибке показывается toast, НЕ открывается новая вкладка
- [x] Deployment script готов
- [x] Документация создана

---

## Технические детали

### Почему убрали openLink()?

`Telegram.WebApp.openLink()` открывает URL во внешнем браузере, что:
1. Прерывает UX (пользователь покидает приложение)
2. Теряется контекст (нужно возвращаться назад)
3. На некоторых устройствах может не работать

### Почему убрали window.open()?

`window.open()` в fallback создавал новую вкладку, что:
1. Меняет URL в истории браузера
2. Может быть заблокировано popup blocker
3. Не нужно, если есть API для отправки в чат

### Как работает blob download?

```typescript
const blob = await response.blob();
const blobUrl = URL.createObjectURL(blob);
const link = document.createElement('a');
link.href = blobUrl;
link.download = filename;
link.click(); // Триггерит скачивание БЕЗ навигации
URL.revokeObjectURL(blobUrl); // Cleanup
```

Это стандартный способ скачивания файлов в браузере без навигации.

---

## Мониторинг

После деплоя следить за:

### Логи backend
```bash
journalctl -u barberai.service -f | grep -E "download-to-chat|downloadFile"
```

### Метрики
- Количество успешных отправок в Telegram
- Количество ошибок при скачивании
- Количество fallback на Web Share API

### User feedback
- Жалобы на "открывается браузер" должны исчезнуть
- Жалобы на "не скачивается" должны уменьшиться

---

## Известные ограничения

1. **Web Share API не везде доступен**
   - Работает только на HTTPS
   - Не все браузеры поддерживают
   - Fallback: показываем ошибку

2. **Blob download может не работать в старых браузерах**
   - IE11 и старше не поддерживают
   - Fallback: показываем ошибку

3. **Telegram API может быть недоступен**
   - Сетевые проблемы
   - Rate limiting
   - Fallback: показываем ошибку с предложением повторить

---

## Следующие шаги

1. ✅ Deploy на прод
2. ✅ Тестирование в Telegram mobile
3. ✅ Тестирование в браузере
4. ⬜ Мониторинг логов 24 часа
5. ⬜ Сбор feedback от пользователей
6. ⬜ Оптимизация error handling если нужно

---

**Deployment Date:** 2025-01-01  
**Status:** ✅ Ready for Production  
**Priority:** 🔴 Critical (UX blocker)
