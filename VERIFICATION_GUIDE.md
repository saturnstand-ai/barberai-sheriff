# Руководство по проверке и тестированию AI Barber Bot

## Обзор изменений

### A) FIX: Отправка фото в AI Assistant
**Статус**: ✅ Endpoint `/api/faq/ask-with-images` уже существует в `web_app.py` (строки 1228-1290)

**Проблема**: 404 ошибка на production (https://sheriff24.ru/api/faq/ask-with-images)

**Возможные причины**:
1. Backend не перезапущен после последних изменений
2. Nginx не проксирует правильно на backend
3. Systemd сервис использует старую версию кода

### B) NEW: Определение формы лица
**Endpoint**: `POST /api/vision/face-shape`
**Файл**: `web_app.py` (строки 1324-1436)

### C) NEW: Рекомендации средств из магазина
**Статус**: ✅ Интегрировано в FAQ ответы
**Файл**: `HairFaqPage.tsx` (строки 189-191, 217)

### D) NEW: Share результата
**Статус**: ✅ Кнопка "Поделиться" добавлена
**Файл**: `HairFaqPage.tsx` (строки 416-431)

---

## 1. Проверка Backend на сервере

### 1.1 Проверить, что endpoint существует в OpenAPI

```bash
# На сервере (SSH)
curl -s http://127.0.0.1:8001/openapi.json | grep -A 5 "ask-with-images"
```

**Ожидаемый результат**: Должен показать endpoint `/api/faq/ask-with-images`

Если **НЕ найдено**:
```bash
# Проверить, что используется правильный файл web_app.py
grep -n "ask-with-images" /path/to/web_app.py

# Должно показать строку ~1228
```

### 1.2 Проверить статус сервиса

```bash
# Проверить статус iabarber.service
sudo systemctl status iabarber.service

# Посмотреть последние логи
sudo journalctl -u iabarber.service -n 50 --no-pager

# Проверить, какой порт слушает
sudo netstat -tlnp | grep python
# или
sudo ss -tlnp | grep python
```

**Ожидаемый результат**: Сервис должен быть `active (running)` на порту 8001

### 1.3 Перезапустить backend (если нужно)

```bash
# Перезапустить сервис
sudo systemctl restart iabarber.service

# Проверить статус
sudo systemctl status iabarber.service

# Следить за логами в реальном времени
sudo journalctl -u iabarber.service -f
```

### 1.4 Проверить все новые endpoints

```bash
# 1. Проверить /api/faq/ask-with-images
curl -s http://127.0.0.1:8001/openapi.json | grep -n "ask-with-images"

# 2. Проверить /api/vision/face-shape
curl -s http://127.0.0.1:8001/openapi.json | grep -n "face-shape"

# 3. Проверить health endpoint
curl http://127.0.0.1:8001/health
```

---

## 2. Тестирование endpoints локально (на сервере)

### 2.1 Тест /api/faq/ask-with-images

```bash
# Создать тестовое изображение (если нет)
# Или использовать существующее: test_image.png

# Тест с одним изображением
curl -i -X POST http://127.0.0.1:8001/api/faq/ask-with-images \
  -F "question=Какая стрижка мне подойдет?" \
  -F "images=@test_image.png"

# Тест с несколькими изображениями
curl -i -X POST http://127.0.0.1:8001/api/faq/ask-with-images \
  -F "question=Проанализируй мои волосы" \
  -F "images=@test_image.png" \
  -F "images=@test_image.png"
```

**Ожидаемый результат**:
```
HTTP/1.1 200 OK
Content-Type: application/json

{"answer":"...текст ответа от AI..."}
```

**Если 404**:
- Endpoint не зарегистрирован → перезапустить сервис
- Проверить, что используется правильный web_app.py

**Если 500**:
- Проверить логи: `sudo journalctl -u iabarber.service -n 100`
- Проверить .env файл (GOOGLE_API_KEY настроен?)

### 2.2 Тест /api/vision/face-shape

```bash
# Тест определения формы лица
curl -i -X POST http://127.0.0.1:8001/api/vision/face-shape \
  -F "photo=@test_image.png"
```

**Ожидаемый результат**:
```json
{
  "face_shape": "oval",
  "confidence": 0.85,
  "tips": "Для овального лица подходят...",
  "recommended_style_ids": ["classic_short", "modern_fade", "textured_crop"]
}
```

---

## 3. Тестирование через HTTPS (production)

### 3.1 Проверить Nginx конфигурацию

```bash
# Проверить конфигурацию Nginx
sudo nginx -t

# Посмотреть конфигурацию для sheriff24.ru
sudo cat /etc/nginx/sites-enabled/sheriff24.ru
# или
sudo cat /etc/nginx/conf.d/sheriff24.ru.conf
```

**Проверить, что есть проксирование**:
```nginx
location /api/ {
    proxy_pass http://127.0.0.1:8001/api/;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_read_timeout 300s;  # Важно для долгих AI запросов
}
```

### 3.2 Перезапустить Nginx (если изменили конфиг)

```bash
sudo systemctl reload nginx
# или
sudo systemctl restart nginx
```

### 3.3 Тест через HTTPS

```bash
# Тест /api/faq/ask-with-images через HTTPS
curl -i -X POST https://sheriff24.ru/api/faq/ask-with-images \
  -F "question=Тест" \
  -F "images=@test_image.png"

# Тест /api/vision/face-shape через HTTPS
curl -i -X POST https://sheriff24.ru/api/vision/face-shape \
  -F "photo=@test_image.png"
```

**Если 502 Bad Gateway**:
- Backend не запущен: `sudo systemctl start iabarber.service`
- Nginx не может подключиться к backend

**Если 504 Gateway Timeout**:
- Увеличить `proxy_read_timeout` в Nginx
- Проверить, что backend отвечает: `curl http://127.0.0.1:8001/health`

---

## 4. Проверка Frontend

### 4.1 Локальная разработка

```bash
# Перейти в папку frontend
cd frontend

# Установить зависимости (если нужно)
npm install

# Запустить dev сервер
npm run dev

# Открыть в браузере
# http://localhost:5173
```

**Что проверить**:
1. ✅ Кнопка прикрепления фото работает
2. ✅ Отправка фото в AI Assistant
3. ✅ Отображается карточка "Форма лица" после анализа
4. ✅ Кнопка "Поделиться" открывает Telegram share
5. ✅ Кнопка "Средства" открывает магазин

### 4.2 Production build

```bash
# Собрать production версию
npm run build

# Превью production сборки
npm run preview

# Открыть в браузере
# http://localhost:4173
```

### 4.3 Деплой на сервер

```bash
# На локальной машине: собрать frontend
cd frontend
npm run build

# Скопировать на сервер (пример)
scp -r dist/* user@sheriff24.ru:/var/www/sheriff24.ru/html/

# Или если используется CI/CD, просто push в git
git add .
git commit -m "feat: add face shape detection and share functionality"
git push origin main
```

---

## 5. Проверка в Telegram WebApp

### 5.1 Открыть бота в Telegram

1. Открыть бота: https://t.me/sheriff_barber_bot
2. Нажать "Запустить" или отправить `/start`
3. Перейти в раздел "AI-Советы"

### 5.2 Тестовые сценарии

#### Сценарий 1: Отправка фото без вопроса
1. Нажать кнопку 📎 (прикрепить фото)
2. Выбрать фото лица
3. Нажать "Отправить" (без текста)
4. **Ожидается**: AI проанализирует фото и даст рекомендации

#### Сценарий 2: Отправка фото с вопросом
1. Написать вопрос: "Какая стрижка мне подойдет?"
2. Прикрепить фото
3. Отправить
4. **Ожидается**: 
   - Появится индикатор "👤 Анализирую форму лица"
   - Появится карточка с формой лица
   - AI даст персонализированные рекомендации

#### Сценарий 3: Поделиться результатом
1. После получения ответа от AI
2. Нажать кнопку "📤 Поделиться"
3. **Ожидается**: Откроется Telegram share с текстом совета

#### Сценарий 4: Рекомендации средств
1. Задать вопрос: "Какие средства для укладки посоветуешь?"
2. **Ожидается**: AI упомянет товары из магазина (пудра, паста, помада и т.д.)
3. Нажать кнопку "🛒 Средства"
4. **Ожидается**: Откроется вкладка магазина

---

## 6. Диагностика проблем

### Проблема: 404 на /api/faq/ask-with-images

**Решение**:
```bash
# 1. Проверить, что endpoint есть в коде
grep -n "ask-with-images" web_app.py

# 2. Перезапустить backend
sudo systemctl restart iabarber.service

# 3. Проверить OpenAPI
curl http://127.0.0.1:8001/openapi.json | grep ask-with-images

# 4. Проверить логи
sudo journalctl -u iabarber.service -n 100
```

### Проблема: Фото не отправляется с фронтенда

**Проверка**:
1. Открыть DevTools (F12) → Console
2. Добавить `?debug=1` к URL: `https://sheriff24.ru/?debug=1`
3. Попробовать отправить фото
4. Смотреть логи в консоли

**Возможные причины**:
- CORS ошибка → проверить CORS в web_app.py
- Размер файла > 5MB → уменьшить фото
- Неправильный MIME type → проверить формат (JPG/PNG)

### Проблема: Face shape detection не работает

**Проверка**:
```bash
# Проверить, что endpoint доступен
curl -X POST http://127.0.0.1:8001/api/vision/face-shape \
  -F "photo=@test_image.png"

# Проверить логи
sudo journalctl -u iabarber.service | grep "Face shape"
```

**Возможные причины**:
- Google API key не настроен → проверить .env
- Timeout → увеличить timeout в client.ts
- Неправильный формат ответа от AI → проверить логи

### Проблема: Share не открывает Telegram

**Решение**:
- Проверить, что код работает в Telegram WebApp (не в обычном браузере)
- Проверить, что `window.Telegram.WebApp` доступен
- Fallback на обычный `window.open()` для браузера

---

## 7. Мониторинг и логи

### Backend логи

```bash
# Последние 100 строк
sudo journalctl -u iabarber.service -n 100 --no-pager

# В реальном времени
sudo journalctl -u iabarber.service -f

# Фильтр по ошибкам
sudo journalctl -u iabarber.service -p err -n 50

# Логи за последний час
sudo journalctl -u iabarber.service --since "1 hour ago"
```

### Nginx логи

```bash
# Access log
sudo tail -f /var/log/nginx/access.log

# Error log
sudo tail -f /var/log/nginx/error.log

# Фильтр по /api/faq/ask-with-images
sudo grep "ask-with-images" /var/log/nginx/access.log
```

---

## 8. Команды быстрого старта

### Полный перезапуск системы

```bash
# 1. Перезапустить backend
sudo systemctl restart iabarber.service

# 2. Перезапустить Nginx
sudo systemctl reload nginx

# 3. Проверить статус
sudo systemctl status iabarber.service
sudo systemctl status nginx

# 4. Проверить endpoints
curl http://127.0.0.1:8001/health
curl -s http://127.0.0.1:8001/openapi.json | grep -c "ask-with-images"
```

### Быстрый тест всех новых функций

```bash
# Создать тестовый скрипт
cat > test_endpoints.sh << 'EOF'
#!/bin/bash

echo "=== Testing /api/faq/ask-with-images ==="
curl -s -X POST http://127.0.0.1:8001/api/faq/ask-with-images \
  -F "question=test" \
  -F "images=@test_image.png" | jq -r '.answer' | head -c 100
echo ""

echo "=== Testing /api/vision/face-shape ==="
curl -s -X POST http://127.0.0.1:8001/api/vision/face-shape \
  -F "photo=@test_image.png" | jq '.'
echo ""

echo "=== Testing health ==="
curl -s http://127.0.0.1:8001/health | jq '.'
EOF

chmod +x test_endpoints.sh
./test_endpoints.sh
```

---

## 9. Чеклист финальной проверки

### Backend
- [ ] `iabarber.service` запущен и работает
- [ ] `/api/faq/ask-with-images` возвращает 200 OK
- [ ] `/api/vision/face-shape` возвращает 200 OK
- [ ] OpenAPI документация содержит оба endpoint
- [ ] Логи не показывают ошибок

### Frontend
- [ ] `npm run build` проходит без ошибок
- [ ] Кнопка прикрепления фото работает
- [ ] Отправка фото не вызывает 404
- [ ] Карточка формы лица отображается
- [ ] Кнопка "Поделиться" работает
- [ ] Кнопка "Средства" открывает магазин
- [ ] Кнопка "Записаться" работает (не сломана)

### Production
- [ ] HTTPS работает: https://sheriff24.ru/api/faq/ask-with-images
- [ ] Nginx проксирует запросы на backend
- [ ] Timeout настроен правильно (300s)
- [ ] CORS настроен правильно

### Telegram WebApp
- [ ] Бот открывается в Telegram
- [ ] AI-Советы работают
- [ ] Фото отправляются успешно
- [ ] Share открывает Telegram share dialog
- [ ] Все кнопки работают

---

## 10. Контакты и поддержка

**Файлы для проверки**:
- Backend: `web_app.py` (строки 1228-1290, 1324-1436)
- Frontend: `frontend/src/pages/HairFaqPage.tsx`
- API Client: `frontend/src/api/client.ts`

**Systemd сервис**: `iabarber.service`

**Порты**:
- Backend: 8001
- Frontend dev: 5173
- Frontend preview: 4173

**Важные переменные окружения** (.env):
- `GOOGLE_API_KEY` - для AI Vision
- `TELEGRAM_TOKEN` - для отправки в Telegram
- `IMAGES_MODEL` - модель для генерации

---

## Итоги

✅ **Реализовано**:
1. Endpoint `/api/faq/ask-with-images` (уже существовал)
2. Endpoint `/api/vision/face-shape` (новый)
3. Автоматическое определение формы лица при отправке фото
4. Отображение карточки с формой лица и рекомендациями
5. Интеграция рекомендаций товаров из магазина в ответы AI
6. Кнопка "Поделиться" для share в Telegram
7. Все существующие кнопки сохранены ("Записаться", "Средства")

🔧 **Требуется на сервере**:
1. Перезапустить `iabarber.service` если endpoint не найден
2. Проверить Nginx конфигурацию и timeout
3. Собрать и задеплоить новый frontend

📝 **Минимальные изменения**:
- Все изменения обратно совместимы
- Не требуется миграция БД
- Не требуется изменение .env (если GOOGLE_API_KEY уже настроен)
