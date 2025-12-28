# Deployment Guide: Watermark + Download Fix + Promotions

## Изменения

### 1. Backend (web_app.py)
- ✅ Добавлен endpoint `/api/generated/{image_id}/download` для скачивания с watermark
- ✅ Добавлена функция `add_watermark_sheriff()` для наложения водяного знака
- ✅ Watermark: "Sheriff AI • Barbershop" в правом нижнем углу
- ✅ Полупрозрачная черная подложка с закругленными углами
- ✅ Адаптивный размер шрифта (зависит от ширины изображения)
- ✅ Высокое качество JPEG (95%)
- ✅ Headers: `Content-Disposition: attachment`, `Cache-Control: no-store`

### 2. Frontend (HairstyleStudio.tsx)
- ✅ Обновлена функция `handleDownload()`:
  - Для Telegram: использует `/download` endpoint
  - Для браузера: использует `/download` endpoint с `<a download>`
  - Fallback на blob если нет `generatedImageId`
- ✅ Имя файла: `SheriffAI_YYYYMMDD_HHMMSS.jpg`
- ✅ Toast уведомления улучшены

### 3. Promotions (PromotionsPage.tsx)
- ✅ Уже улучшено в предыдущих коммитах:
  - Большое фото (144px width)
  - Минимум текста
  - Акцент на цене (text-3xl)
  - Подпись внизу

### 4. Telegram Bot (/start)
- ✅ Уже работает корректно (handlers/start.py):
  - Приветствие с именем пользователя
  - Inline кнопки для открытия Mini App
  - Регистрация пользователя в БД
  - Логирование

## Deployment Commands

### 1. Backup текущих файлов

```bash
ssh root@144.31.74.211

cd /opt/iabarber.sheriff

# Создать бэкап
cp web_app.py web_app.py.bak_$(date +%Y%m%d_%H%M%S)
cp -r frontend/dist frontend/dist.bak_$(date +%Y%m%d_%H%M%S)
```

### 2. Загрузить файлы (с локальной машины)

```powershell
# На Windows PowerShell

# Собрать фронтенд
cd C:\path\to\ai-barber-bot-sherif\frontend
npm run build
cd dist
tar -czf ..\frontend-dist.tar.gz *
cd ..\..

# Загрузить на сервер
scp web_app.py root@144.31.74.211:/tmp/
scp frontend\frontend-dist.tar.gz root@144.31.74.211:/tmp/
```

### 3. Деплой на сервере

```bash
ssh root@144.31.74.211

cd /opt/iabarber.sheriff

# Копировать backend
cp /tmp/web_app.py ./

# Деплой фронтенда
rm -rf frontend/dist/*
tar -xzf /tmp/frontend-dist.tar.gz -C frontend/dist/

# Установить права
chown -R caddy:caddy /opt/iabarber.sheriff

# Очистить Python cache
find . -type d -name __pycache__ -exec rm -rf {} + 2>/dev/null || true
find . -name "*.pyc" -delete

# Перезапустить сервис
systemctl restart iabarber.service

# Проверить статус
systemctl status iabarber.service --no-pager
```

### 4. Проверка

```bash
# 1. Health check
curl -I http://localhost:8001/health
# Ожидается: HTTP/1.1 200 OK

# 2. Проверить API styles
curl http://localhost:8001/api/styles | jq '.styles | length'
# Ожидается: число стилей (например, 20)

# 3. Проверить новый endpoint (нужен реальный image_id)
# Получить image_id из логов после генерации
curl -I http://localhost:8001/api/generated/test_id/download
# Ожидается: HTTP/1.1 404 (если test_id не существует)
# или HTTP/1.1 200 с Content-Disposition: attachment

# 4. Проверить через домен
curl -I https://sheriff24.ru/health
# Ожидается: HTTP/2 200

# 5. Проверить фронтенд
curl -I https://sheriff24.ru/
# Ожидается: HTTP/2 200, content-type: text/html

# 6. Логи
journalctl -u iabarber.service -n 50 --no-pager
```

## Тестирование в Telegram

### 1. Проверить /start
1. Открыть бота: https://t.me/sheriff_barber_bot
2. Отправить `/start`
3. Должно прийти приветствие с кнопками
4. Кнопка "✨ Примерить причёску" должна открыть Mini App

### 2. Проверить скачивание
1. В Mini App сгенерировать причёску
2. Нажать кнопку "Скачать"
3. Должно открыться изображение (не blob URL)
4. Долгое нажатие → "Сохранить изображение"
5. Проверить что на изображении есть watermark "Sheriff AI • Barbershop"

### 3. Проверить в браузере
1. Открыть https://sheriff24.ru в браузере
2. Сгенерировать причёску
3. Нажать "Скачать"
4. Файл должен скачаться с именем `SheriffAI_YYYYMMDD_HHMMSS.jpg`
5. Открыть файл - должен быть watermark

## Rollback (если нужно)

```bash
ssh root@144.31.74.211

cd /opt/iabarber.sheriff

# Остановить сервис
systemctl stop iabarber.service

# Восстановить бэкап
cp web_app.py.bak_YYYYMMDD_HHMMSS web_app.py
rm -rf frontend/dist
mv frontend/dist.bak_YYYYMMDD_HHMMSS frontend/dist

# Запустить сервис
systemctl start iabarber.service
systemctl status iabarber.service --no-pager
```

## Troubleshooting

### Watermark не добавляется

**Проблема**: Изображения скачиваются без watermark

**Решение**:
```bash
# Проверить логи
journalctl -u iabarber.service -f | grep watermark

# Проверить что PIL установлен
cd /opt/iabarber.sheriff
source .venv/bin/activate
python -c "from PIL import Image, ImageDraw, ImageFont; print('OK')"

# Если ошибка - переустановить Pillow
pip install --upgrade Pillow
systemctl restart iabarber.service
```

### Шрифт не загружается

**Проблема**: Watermark использует дефолтный шрифт (мелкий)

**Решение**:
```bash
# Установить шрифты DejaVu (если нет)
apt install -y fonts-dejavu-core

# Проверить наличие
ls -lh /usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf

# Перезапустить сервис
systemctl restart iabarber.service
```

### Download endpoint возвращает 404

**Проблема**: `/api/generated/{id}/download` возвращает 404

**Решение**:
```bash
# Проверить что web_app.py обновлен
grep "def download_generated_image" /opt/iabarber.sheriff/web_app.py

# Если нет - повторить деплой
# Очистить cache
cd /opt/iabarber.sheriff
find . -type d -name __pycache__ -exec rm -rf {} + 2>/dev/null || true
systemctl restart iabarber.service
```

### Telegram не скачивает

**Проблема**: В Telegram кнопка "Скачать" не работает

**Решение**:
- Проверить что используется `/download` endpoint (не `/api/generated/{id}`)
- Проверить логи фронтенда в DevTools (если доступно)
- Убедиться что `generatedImageId` присутствует в state
- Проверить что домен доступен по HTTPS

## Checklist

- [ ] Backend обновлен (web_app.py)
- [ ] Frontend собран и задеплоен
- [ ] Сервис перезапущен
- [ ] Health check проходит
- [ ] /start в боте работает
- [ ] Скачивание в Telegram работает
- [ ] Watermark добавляется
- [ ] Скачивание в браузере работает
- [ ] Акции отображаются корректно

## Notes

- Watermark добавляется только при скачивании (endpoint `/download`)
- Просмотр изображения (endpoint без `/download`) остается без watermark
- Качество JPEG: 95% (высокое, но сжатое)
- Размер шрифта адаптивный: `max(20, img.width // 40)`
- Подложка: черная, 70% непрозрачности, закругленные углы (radius=8)
- Текст: белый, позиция - правый нижний угол с отступами
