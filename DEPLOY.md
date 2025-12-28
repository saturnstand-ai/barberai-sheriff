# Deployment Guide - Final Fixes

## Изменения

### 1. Telegram Cache Bust ✅
- `config.py`: `APP_VERSION = "20250101_1"` для cache busting
- `handlers/start.py`: все WebApp URLs с `?v={APP_VERSION}`

### 2. Кнопка "Сохранить в Telegram" ✅
- `web_app.py`: endpoint `POST /api/generated/{id}/send-to-telegram`
- `frontend/src/api/client.ts`: функция `sendGeneratedToTelegram()`
- `frontend/src/pages/HairstyleStudio.tsx`: 
  - Telegram: кнопка "Сохранить в Telegram"
  - Браузер: кнопка "Скачать"

### 3. Акции - фото доминирует ✅
- `frontend/src/pages/PromotionsPage.tsx`: вертикальные карточки, большие фото (h-56 = 224px)

---

## Список изменённых файлов

**Backend:**
1. `config.py` - APP_VERSION
2. `handlers/start.py` - cache busting
3. `web_app.py` - endpoint send-to-telegram

**Frontend:**
4. `frontend/src/api/client.ts` - sendGeneratedToTelegram()
5. `frontend/src/pages/HairstyleStudio.tsx` - патч применён
6. `frontend/src/pages/PromotionsPage.tsx` - вертикальные карточки

---

## Команды деплоя

### 1. Локально (Windows PowerShell)

```powershell
# Перейти в директорию проекта
cd C:\path\to\ai-barber-bot-sherif

# Создать архив фронтенда
cd frontend\dist
tar -czf ..\frontend-dist.tar.gz *
cd ..\..

# Загрузить файлы на сервер
scp config.py root@144.31.74.211:/tmp/
scp handlers\start.py root@144.31.74.211:/tmp/
scp web_app.py root@144.31.74.211:/tmp/
scp frontend\frontend-dist.tar.gz root@144.31.74.211:/tmp/
```

### 2. На сервере (bash)

```bash
# Подключиться к серверу
ssh root@144.31.74.211

# Перейти в директорию проекта
cd /opt/iabarber.sheriff

# === БЭКАПЫ ===
cp config.py config.py.bak_$(date +%Y%m%d_%H%M%S)
cp handlers/start.py handlers/start.py.bak_$(date +%Y%m%d_%H%M%S)
cp web_app.py web_app.py.bak_$(date +%Y%m%d_%H%M%S)
cp -r frontend/dist frontend/dist.bak_$(date +%Y%m%d_%H%M%S)

# === КОПИРОВАНИЕ BACKEND ===
cp /tmp/config.py ./
cp /tmp/start.py ./handlers/
cp /tmp/web_app.py ./

# === ДЕПЛОЙ FRONTEND ===
rm -rf frontend/dist/*
tar -xzf /tmp/frontend-dist.tar.gz -C frontend/dist/

# === ПРАВА ===
chown -R caddy:caddy /opt/iabarber.sheriff

# === ОЧИСТКА PYTHON CACHE ===
find . -type d -name __pycache__ -exec rm -rf {} + 2>/dev/null || true
find . -name "*.pyc" -delete

# === ПЕРЕЗАПУСК СЕРВИСА ===
systemctl restart barberai.service

# === ПРОВЕРКА СТАТУСА ===
systemctl status barberai.service --no-pager

# === ЛОГИ (последние 20 строк) ===
journalctl -u barberai.service -n 20 --no-pager
```

---

## Проверка после деплоя

### 1. Backend Health Check

```bash
# На сервере
curl -I http://localhost:8001/health
# Ожидается: HTTP/1.1 200 OK

# Проверить API стилей
curl http://localhost:8001/api/styles | jq '.styles | length'
# Ожидается: число стилей (например, 20)
```

### 2. Frontend

```bash
# Проверить главную страницу
curl -I https://sheriff24.ru/
# Ожидается: HTTP/2 200

# Проверить статику (CSS)
curl -I https://sheriff24.ru/assets/index-*.css
# Ожидается: HTTP/2 200

# Проверить статику (JS)
curl -I https://sheriff24.ru/assets/index-*.js
# Ожидается: HTTP/2 200
```

### 3. Telegram WebApp

**Проверка cache bust:**
1. Открыть бота: https://t.me/sheriff_barber_bot
2. Отправить `/start`
3. Нажать "✨ Примерить причёску"
4. **Проверить URL в DevTools**: должен содержать `?v=20250101_1`

**Проверка кнопки "Сохранить в Telegram":**
1. Сгенерировать причёску
2. **Проверить кнопку**: должна быть "Сохранить в Telegram" (не "Скачать")
3. Нажать кнопку
4. **Ожидается**: файл с watermark приходит в чат с ботом

### 4. Обычный браузер

1. Открыть https://sheriff24.ru
2. Сгенерировать причёску
3. **Проверить кнопку**: должна быть "Скачать"
4. Нажать "Скачать"
5. **Ожидается**: файл `SheriffAI_YYYYMMDD_HHMMSS.jpg` скачивается с watermark

### 5. Акции

1. Открыть раздел "Акции" в WebApp
2. **Проверить**:
   - Фото большие (224px высота)
   - Вертикальные карточки (фото сверху, текст снизу)
   - Цена крупная (text-4xl)
   - Минимум текста

### 6. Тест send-to-telegram endpoint

```bash
# На сервере (требует реальный image_id и Telegram auth)
# Этот endpoint проверяется через фронтенд, так как требует авторизации

# Проверить логи при отправке
journalctl -u barberai.service -f | grep "send-to-telegram"
```

---

## Откат (если что-то пошло не так)

```bash
# На сервере
cd /opt/iabarber.sheriff

# Остановить сервис
systemctl stop barberai.service

# Восстановить бэкапы (замени YYYYMMDD_HHMMSS на реальную дату)
cp config.py.bak_YYYYMMDD_HHMMSS config.py
cp handlers/start.py.bak_YYYYMMDD_HHMMSS handlers/start.py
cp web_app.py.bak_YYYYMMDD_HHMMSS web_app.py
rm -rf frontend/dist
mv frontend/dist.bak_YYYYMMDD_HHMMSS frontend/dist

# Запустить сервис
systemctl start barberai.service
systemctl status barberai.service
```

---

## Troubleshooting

### Telegram кэш не обновляется

**Решение**: Увеличь `APP_VERSION` в `config.py`:

```bash
# На сервере
cd /opt/iabarber.sheriff
nano config.py
# Измени: APP_VERSION: str = "20250101_2"
systemctl restart barberai.service
```

### Кнопка "Сохранить в Telegram" не работает

**Проверь логи:**
```bash
journalctl -u barberai.service -f
```

**Проверь TELEGRAM_TOKEN:**
```bash
grep TELEGRAM_TOKEN /opt/iabarber.sheriff/.env
# Должен быть заполнен (не показывай значение!)
```

**Временно отключи auth для тестирования:**
```bash
# В .env
TELEGRAM_AUTH_REQUIRED=false
systemctl restart barberai.service
```

### Фото в акциях не отображаются

```bash
# Проверить файлы
ls -lh /opt/iabarber.sheriff/frontend/dist/assets/promo_*
# Должны быть: promo_first_haircut-*.jpg, promo_student-*.jpg, promo_father_son-*.jpg
```

### Сервис не запускается

```bash
# Проверить логи
journalctl -u barberai.service -n 50 --no-pager

# Проверить синтаксис Python
cd /opt/iabarber.sheriff
python3 -m py_compile web_app.py
python3 -m py_compile config.py
python3 -m py_compile handlers/start.py
```

---

## Важные заметки

1. **APP_VERSION**: Меняй при каждом деплое фронта
2. **Сервис**: `barberai.service` (НЕ iabarber.service)
3. **Путь**: `/opt/iabarber.sheriff`
4. **Watermark**: Автоматически добавляется при отправке в Telegram
5. **Кнопки**: 
   - Telegram → "Сохранить в Telegram"
   - Браузер → "Скачать"
6. **Акции**: Вертикальные карточки с большими фото

---

## Контрольный чеклист

- [ ] APP_VERSION увеличен в config.py (если нужно)
- [ ] Frontend собран (`npm run build`)
- [ ] Python файлы скомпилированы без ошибок
- [ ] Архив frontend-dist.tar.gz создан
- [ ] Файлы загружены на сервер (scp)
- [ ] Бэкапы созданы на сервере
- [ ] Backend файлы скопированы
- [ ] Frontend распакован в dist/
- [ ] Права установлены (caddy:caddy)
- [ ] Python cache очищен
- [ ] Сервис перезапущен (barberai.service)
- [ ] Health check прошёл (200 OK)
- [ ] Telegram WebApp открывается с новой версией
- [ ] Кнопка "Сохранить в Telegram" работает
- [ ] Кнопка "Скачать" работает в браузере
- [ ] Акции отображаются с большими фото
- [ ] Watermark присутствует на файлах
