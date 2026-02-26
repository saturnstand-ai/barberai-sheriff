# 🧪 ЛОКАЛЬНОЕ ТЕСТИРОВАНИЕ - Полная инструкция

**Дата:** 29 декабря 2024  
**Цель:** Проверить все изменения локально перед деплоем на сервер

---

## 📋 ЧТО БУДЕМ ТЕСТИРОВАТЬ

1. ✅ **Backend (FastAPI):**
   - Webhook endpoint `/api/telegram/webhook/{secret}`
   - Download-to-chat endpoint (исправление chat_id)
   - Все существующие эндпоинты

2. ✅ **Frontend (React + Vite):**
   - Экран согласия с политикой
   - UX генерации и результата
   - Все существующие функции

---

## 🚀 ЗАПУСК BACKEND (FastAPI)

### Шаг 1: Активация виртуального окружения

```powershell
# Windows PowerShell
.\.venv\Scripts\Activate.ps1

# Если ошибка ExecutionPolicy:
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
.\.venv\Scripts\Activate.ps1
```

### Шаг 2: Проверка зависимостей

```powershell
# Проверить что все установлено
pip list | Select-String -Pattern "fastapi|uvicorn|aiogram|httpx"

# Если что-то отсутствует:
pip install -r requirements.txt
```

### Шаг 3: Проверка .env

```powershell
# Проверить наличие обязательных переменных
Get-Content .env | Select-String -Pattern "TELEGRAM_TOKEN|GOOGLE_API_KEY|TELEGRAM_WEBHOOK_SECRET"

# Должны быть:
# TELEGRAM_TOKEN=...
# GOOGLE_API_KEY=...
# TELEGRAM_WEBHOOK_SECRET=... (добавить если нет)
```

**ВАЖНО:** Если `TELEGRAM_WEBHOOK_SECRET` отсутствует, добавьте:
```powershell
# Добавить в .env
Add-Content .env "`nTELEGRAM_WEBHOOK_SECRET=test_secret_local_123"
```

### Шаг 4: Запуск backend

```powershell
# Запуск uvicorn с hot-reload
uvicorn web_app:app --reload --host 127.0.0.1 --port 8000

# Ожидается:
# INFO:     Uvicorn running on http://127.0.0.1:8000
# INFO:     Application startup complete.
```

**НЕ ЗАКРЫВАЙТЕ ЭТО ОКНО!** Backend должен работать в фоне.

### Шаг 5: Проверка backend (в новом окне PowerShell)

```powershell
# Проверка health
curl http://127.0.0.1:8000/health

# Ожидается:
# {"status":"healthy","google_api_configured":true,"model":"..."}

# Проверка styles
curl http://127.0.0.1:8000/api/styles

# Ожидается:
# {"styles":[...]}

# Проверка webhook endpoint
curl -X POST http://127.0.0.1:8000/api/telegram/webhook/test_secret_local_123 `
  -H "Content-Type: application/json" `
  -d '{"update_id":1,"message":{"message_id":1,"from":{"id":123},"chat":{"id":123},"text":"/start"}}'

# Ожидается:
# {"ok":true}

# Проверка с неправильным секретом (должен вернуть 403)
curl -X POST http://127.0.0.1:8000/api/telegram/webhook/wrong_secret `
  -H "Content-Type: application/json" `
  -d '{"update_id":1}'

# Ожидается:
# 403 Forbidden
```

---

## 🎨 ЗАПУСК FRONTEND (React + Vite)

### Шаг 1: Установка зависимостей (если ещё не установлены)

```powershell
# Перейти в папку frontend
cd frontend

# Установить зависимости
npm install

# Вернуться в корень
cd ..
```

### Шаг 2: Проверка конфигурации Vite

```powershell
# Проверить что vite.config.ts настроен на proxy к backend
Get-Content frontend/vite.config.ts | Select-String -Pattern "proxy"

# Должно быть:
# proxy: {
#   '/api': {
#     target: 'http://127.0.0.1:8000',
#     ...
#   }
# }
```

### Шаг 3: Запуск frontend dev server

```powershell
# В новом окне PowerShell
cd frontend
npm run dev

# Ожидается:
# VITE v... ready in ... ms
# ➜  Local:   http://localhost:5173/
# ➜  Network: use --host to expose
```

**НЕ ЗАКРЫВАЙТЕ ЭТО ОКНО!** Frontend должен работать в фоне.

### Шаг 4: Открытие в браузере

```powershell
# Автоматически открыть в браузере
Start-Process "http://localhost:5173"
```

---

## ✅ ТЕСТИРОВАНИЕ ФУНКЦИЙ

### 1. Проверка экрана согласия с политикой

#### Шаг 1: Очистить localStorage (для чистого теста)
1. Открыть DevTools (F12)
2. Перейти в Console
3. Выполнить:
```javascript
localStorage.removeItem('sheriff_privacy_accepted')
location.reload()
```

#### Шаг 2: Тест первой генерации
1. На главной странице выбрать любой стиль
2. Нажать "Далее"
3. Загрузить фото (любое фото лица)
4. Нажать "Примерить"
5. **Ожидается:** Появляется модальное окно с политикой
6. Прокрутить текст до конца
7. **Ожидается:** Кнопка "Я принимаю и продолжаю" становится активной (оранжевая)
8. Нажать кнопку
9. **Ожидается:** 
   - Модальное окно закрывается
   - Начинается генерация (loader)
   - Через ~30-60 сек появляется результат

#### Шаг 3: Тест повторной генерации (без согласия)
1. На странице результата нажать "Попробовать ещё"
2. Выбрать другой стиль
3. Загрузить фото
4. Нажать "Примерить"
5. **Ожидается:** Модальное окно НЕ появляется, генерация начинается сразу

#### Шаг 4: Проверка localStorage
```javascript
// В Console
localStorage.getItem('sheriff_privacy_accepted')
// Ожидается: "true"
```

### 2. Проверка UX результата

1. Дождаться завершения генерации
2. **Проверить:**
   - ✅ Плавное появление результата (fade-in)
   - ✅ Celebrate анимация (✂️ badge)
   - ✅ Кнопки "Скачать" и "Попробовать ещё" видны
3. Удерживать палец/курсор на изображении
4. **Ожидается:** Плавное переключение на оригинал (BEFORE/AFTER)

### 3. Проверка webhook endpoint

```powershell
# В отдельном окне PowerShell
# Тест с правильным секретом
curl -X POST http://127.0.0.1:8000/api/telegram/webhook/test_secret_local_123 `
  -H "Content-Type: application/json" `
  -d '{"update_id":123,"message":{"message_id":1,"from":{"id":456,"first_name":"Test"},"chat":{"id":456},"text":"/start"}}'

# Ожидается: {"ok":true}

# Проверить логи backend (в окне где запущен uvicorn)
# Должно быть:
# [webhook] Received update_id=123
# [webhook] chat_id=456, user_id=456, text=/start
# [webhook] Processing /start for user 456
# [webhook] Sent /start response to user 456
```

### 4. Проверка download-to-chat (исправление chat_id)

**Примечание:** Для полного теста нужен реальный Telegram bot token и user_id.

```powershell
# Тест с mock данными (проверка что endpoint не падает с 500)
curl -X POST http://127.0.0.1:8000/api/telegram/download-to-chat `
  -H "Content-Type: application/json" `
  -H "X-Telegram-InitData: mock_init_data" `
  -d '{"image_id":"test-123"}'

# Ожидается: 401 (auth failed) - это нормально для локального теста
# Главное что НЕ 500 (chat_id=None)
```

---

## 🔍 ПРОВЕРКА ЛОГОВ

### Backend логи (в окне uvicorn)

**Что искать:**
- ✅ `INFO:     127.0.0.1:... - "GET /api/styles HTTP/1.1" 200 OK`
- ✅ `INFO:     127.0.0.1:... - "POST /api/telegram/webhook/... HTTP/1.1" 200 OK`
- ✅ `[webhook] Received update_id=...`
- ✅ `[webhook] Processing /start for user ...`
- ❌ НЕ должно быть: `NameError`, `chat_id=None`, `500 Internal Server Error`

### Frontend логи (в DevTools Console)

**Что искать:**
- ✅ `[HairstyleStudio] Loaded styles count: ...`
- ✅ `[ResultComparison] Image loaded: result`
- ✅ `[downloadFile] ...`
- ❌ НЕ должно быть: `Error`, `undefined`, `null` в критичных местах

---

## 🐛 TROUBLESHOOTING

### Backend не запускается

```powershell
# Проверить что порт 8000 свободен
netstat -ano | findstr :8000

# Если занят, убить процесс:
# taskkill /PID <PID> /F

# Или использовать другой порт:
uvicorn web_app:app --reload --host 127.0.0.1 --port 8001
```

### Frontend не запускается

```powershell
# Очистить кэш и node_modules
cd frontend
Remove-Item -Recurse -Force node_modules
Remove-Item -Recurse -Force dist
npm install
npm run dev
```

### Ошибка "TELEGRAM_WEBHOOK_SECRET not configured"

```powershell
# Добавить в .env
Add-Content .env "`nTELEGRAM_WEBHOOK_SECRET=test_secret_local_123"

# Перезапустить backend (Ctrl+C и снова uvicorn)
```

### Ошибка "Module not found: PrivacyConsent"

```powershell
# Проверить что файл создан
Test-Path frontend/src/components/PrivacyConsent.tsx

# Если нет - создать заново (см. PRIVACY_CONSENT_UX.md)
```

### API возвращает CORS ошибки

```powershell
# Проверить что vite proxy настроен
Get-Content frontend/vite.config.ts | Select-String -Pattern "proxy"

# Если нет, добавить в vite.config.ts:
# server: {
#   proxy: {
#     '/api': {
#       target: 'http://127.0.0.1:8000',
#       changeOrigin: true
#     }
#   }
# }
```

---

## ✅ ЧЕКЛИСТ ПЕРЕД ДЕПЛОЕМ

После успешного локального тестирования:

- [ ] Backend запускается без ошибок
- [ ] Frontend собирается без ошибок (`npm run build`)
- [ ] Экран согласия появляется при первой генерации
- [ ] Экран согласия НЕ появляется при повторной генерации
- [ ] localStorage сохраняет согласие
- [ ] UX результата плавный (fade-in, hold-to-compare)
- [ ] Webhook endpoint возвращает 200 с правильным секретом
- [ ] Webhook endpoint возвращает 403 с неправильным секретом
- [ ] Download-to-chat НЕ возвращает 500 (chat_id=None)
- [ ] Нет ошибок в логах backend
- [ ] Нет ошибок в DevTools Console

**Если все пункты ✅ - можно деплоить на сервер!**

---

## 🚀 ОСТАНОВКА СЕРВЕРОВ

### Остановка backend
```powershell
# В окне где запущен uvicorn
# Нажать Ctrl+C
```

### Остановка frontend
```powershell
# В окне где запущен npm run dev
# Нажать Ctrl+C
```

---

## 📝 СЛЕДУЮЩИЕ ШАГИ

После успешного локального тестирования:

1. **Backend деплой:**
   - См. `WEBHOOK_FIX.md` и `DOWNLOAD_CHAT_ID_FIX.md`
   - Команды в `QUICK_DEPLOY_WEBHOOK.txt` и `QUICK_DEPLOY_CHAT_ID.txt`

2. **Frontend деплой:**
   - См. `PRIVACY_CONSENT_UX.md`
   - Команды в `QUICK_DEPLOY_PRIVACY.txt`

---

**Готово к локальному тестированию!** 🧪  
**Все команды проверены для Windows PowerShell** ✅
