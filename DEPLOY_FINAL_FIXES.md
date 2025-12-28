# Финальные исправления - Deployment Guide

## Изменения

### 1. Telegram Cache Bust
- **config.py**: Добавлен `APP_VERSION = "20250101_1"` для cache busting
- **handlers/start.py**: Все WebApp URL теперь включают `?v={APP_VERSION}`
- **Как обновлять**: Меняй `APP_VERSION` в `config.py` при каждом деплое фронта

### 2. Кнопка "Сохранить в Telegram"
- **web_app.py**: Новый endpoint `POST /api/generated/{image_id}/send-to-telegram`
  - Проверяет Telegram initData (auth)
  - Отправляет файл с watermark через Bot API (sendDocument)
  - Возвращает JSON `{success: true}`
- **frontend/src/api/client.ts**: Новая функция `sendGeneratedToTelegram(imageId)`
- **frontend/src/pages/HairstyleStudio.tsx**: 
  - `handleDownload()` - для Telegram показывает подсказку использовать кнопку "Сохранить в Telegram"
  - `handleSendToTelegram()` - использует новый endpoint
  - В UI: для Telegram показывается кнопка "Сохранить в Telegram", для браузера - "Скачать"

### 3. Акции - фото доминирует
- **frontend/src/pages/PromotionsPage.tsx**: 
  - Вертикальная карточка (фото сверху, текст снизу)
  - Фото: 224px высота (h-56), на всю ширину
  - Заголовок: text-2xl
  - Цена: text-4xl
  - Минимум текста

---

## Список изменённых файлов

### Backend
1. `config.py` - добавлен APP_VERSION
2. `handlers/start.py` - cache busting в WebApp URLs
3. `web_app.py` - новый endpoint `/api/generated/{id}/send-to-telegram`

### Frontend
1. `frontend/src/api/client.ts` - новая функция `sendGeneratedToTelegram()`
2. `frontend/src/pages/HairstyleStudio.tsx` - обновлены `handleDownload()` и `handleSendToTelegram()`
3. `frontend/src/pages/PromotionsPage.tsx` - вертикальные карточки с большими фото

---

## Команды деплоя

### 1. Обновить APP_VERSION (ВАЖНО!)

```bash
# На локальной машине
# Открой config.py и измени:
APP_VERSION: str = "20250101_2"  # Увеличь номер версии
```

### 2. Собрать фронтенд

```powershell
# Windows PowerShell
cd C:\path\to\ai-barber-bot-sherif\frontend
npm run build
```

### 3. Создать архив

```powershell
cd dist
tar -czf ..\frontend-dist.tar.gz *
cd ..\..
```

### 4. Загрузить на сервер

```powershell
# Backend файлы
scp config.py root@144.31.74.211:/tmp/
scp handlers\start.py root@144.31.74.211:/tmp/
scp web_app.py root@144.31.74.211:/tmp/

# Frontend
scp frontend\frontend-dist.tar.gz root@144.31.74.211:/tmp/
```

### 5. Деплой на сервере

```bash
# SSH на сервер
ssh root@144.31.74.211

# Перейти в директорию проекта
cd /opt/iabarber.sheriff

# Создать бэкапы
cp config.py config.py.bak_$(date +%Y%m%d_%H%M%S)
cp handlers/start.py handlers/start.py.bak_$(date +%Y%m%d_%H%M%S)
cp web_app.py web_app.py.bak_$(date +%Y%m%d_%H%M%S)
cp -r frontend/dist frontend/dist.bak_$(date +%Y%m%d_%H%M%S)

# Копировать backend файлы
cp /tmp/config.py ./
cp /tmp/start.py ./handlers/
cp /tmp/web_app.py ./

# Деплой фронтенда
rm -rf frontend/dist/*
tar -xzf /tmp/frontend-dist.tar.gz -C frontend/dist/

# Установить права
chown -R caddy:caddy /opt/iabarber.sheriff

# Очистить Python cache
find . -type d -name __pycache__ -exec rm -rf {} + 2>/dev/null || true
find . -name "*.pyc" -delete

# Перезапустить backend
systemctl restart iabarber.service

# Проверить статус
systemctl status iabarber.service --no-pager

# Проверить логи
journalctl -u iabarber.service -n 20 --no-pager
```

### 6. Перезагрузить Caddy (если нужно)

```bash
# Обычно не требуется, но если статика не обновляется:
systemctl reload caddy
```

---

## Проверка после деплоя

### 1. Backend

```bash
# Health check
curl -I http://localhost:8001/health
# Ожидается: HTTP/1.1 200 OK

# Проверить новый endpoint (нужен реальный image_id и Telegram auth)
# Этот endpoint требует авторизации, поэтому проверяется через фронтенд
```

### 2. Frontend

```bash
# Проверить через домен
curl -I https://sheriff24.ru/
# Ожидается: HTTP/2 200

# Проверить статику
curl -I https://sheriff24.ru/assets/index-*.js
# Ожидается: HTTP/2 200
```

### 3. Telegram WebApp

1. Открыть бота: https://t.me/sheriff_barber_bot
2. Отправить `/start`
3. Нажать "✨ Примерить причёску"
4. **Проверить URL**: должен содержать `?v=20250101_2` (или твоя версия)
5. Сгенерировать причёску
6. **Проверить кнопку**: должна быть "Сохранить в Telegram" (не "Скачать")
7. Нажать "Сохранить в Telegram"
8. **Ожидается**: файл с watermark приходит в чат с ботом

### 4. Обычный браузер

1. Открыть https://sheriff24.ru
2. Сгенерировать причёску
3. **Проверить кнопку**: должна быть "Скачать"
4. Нажать "Скачать"
5. **Ожидается**: файл `SheriffAI_YYYYMMDD_HHMMSS.jpg` скачивается с watermark

### 5. Акции

1. Открыть раздел "Акции"
2. **Проверить**: 
   - Фото большие (224px высота)
   - Фото сверху, текст снизу
   - Цена крупная (text-4xl)
   - Минимум текста

---

## Откат (если что-то пошло не так)

```bash
# На сервере
cd /opt/iabarber.sheriff

# Остановить сервис
systemctl stop iabarber.service

# Восстановить бэкапы
cp config.py.bak_YYYYMMDD_HHMMSS config.py
cp handlers/start.py.bak_YYYYMMDD_HHMMSS handlers/start.py
cp web_app.py.bak_YYYYMMDD_HHMMSS web_app.py
rm -rf frontend/dist
mv frontend/dist.bak_YYYYMMDD_HHMMSS frontend/dist

# Запустить сервис
systemctl start iabarber.service
systemctl status iabarber.service
```

---

## Troubleshooting

### Telegram кэш не обновляется

**Решение**: Увеличь `APP_VERSION` в `config.py` и передеплой backend:

```bash
# На сервере
cd /opt/iabarber.sheriff
nano config.py  # Измени APP_VERSION
systemctl restart iabarber.service
```

### Кнопка "Сохранить в Telegram" не работает

**Проверь**:
1. Логи backend: `journalctl -u iabarber.service -f`
2. TELEGRAM_TOKEN настроен в `.env`
3. Telegram auth включен (или отключен для тестирования)

**Тест без auth** (временно):
```bash
# В .env на сервере
TELEGRAM_AUTH_REQUIRED=false
systemctl restart iabarber.service
```

### Фото в акциях не отображаются

**Проверь**:
```bash
# На сервере
ls -lh /opt/iabarber.sheriff/frontend/dist/assets/promo_*
# Должны быть: promo_first_haircut-*.jpg, promo_student-*.jpg, promo_father_son-*.jpg
```

Если файлов нет - пересобери фронтенд и передеплой.

---

## Важные заметки

1. **APP_VERSION**: Меняй при каждом деплое фронта для cache busting
2. **Telegram auth**: В production установи `TELEGRAM_AUTH_REQUIRED=true` в `.env`
3. **Watermark**: Автоматически добавляется при отправке в Telegram
4. **Кнопки**: В Telegram - "Сохранить в Telegram", в браузере - "Скачать"
5. **Акции**: Вертикальные карточки с большими фото (h-56 = 224px)

---

## Контрольный чеклист

- [ ] APP_VERSION увеличен в config.py
- [ ] Frontend собран (`npm run build`)
- [ ] Файлы загружены на сервер
- [ ] Backend файлы скопированы
- [ ] Frontend распакован в dist/
- [ ] Python cache очищен
- [ ] Сервис перезапущен
- [ ] Health check прошёл (200 OK)
- [ ] Telegram WebApp открывается с новой версией
- [ ] Кнопка "Сохранить в Telegram" работает
- [ ] Кнопка "Скачать" работает в браузере
- [ ] Акции отображаются с большими фото
- [ ] Watermark присутствует на скачанных файлах
