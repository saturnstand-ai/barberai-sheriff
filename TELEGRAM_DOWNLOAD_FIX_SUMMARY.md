# Telegram Download Fix - Краткая сводка

## Проблема
Кнопка "Скачать" не работала в Telegram mini-app из-за использования blob URLs, которые Telegram WebView не поддерживает.

## Решение
Изменена логика скачивания:
- **Telegram**: используется server URL `/api/generated/{image_id}` (http/https)
- **Браузер**: используется blob URL (как раньше)

## Изменённые файлы
1. `frontend/src/api/client.ts` - добавлен `serverImageUrl` в ответ `tryHairstyle()`
2. `frontend/src/pages/HairstyleStudio.tsx` - обновлена логика `handleDownload()`

## Backend
Без изменений. Endpoint `/api/generated/{image_id}` уже существует и работает.

## Деплой (кратко)
```bash
# 1. Сборка
cd frontend && npm ci && npm run build

# 2. Упаковка
cd .. && tar -czf frontend-dist.tar.gz -C frontend/dist .

# 3. Загрузка на сервер
scp frontend-dist.tar.gz user@server:/tmp/

# 4. На сервере
ssh user@server
cd /opt/iabarber.sheriff/frontend
rm -rf dist && mkdir -p dist && cd dist
tar -xzf /tmp/frontend-dist.tar.gz
rm /tmp/frontend-dist.tar.gz

# 5. Перезапуск
sudo systemctl restart iabarber.service
```

## Тест
1. Открыть mini-app в Telegram
2. Сгенерировать причёску
3. Нажать "Скачать"
4. Должно открыться изображение (не blob:)
5. Долгое нажатие → "Сохранить изображение"

## Что НЕ трогали
- .env, токены, ключи
- Backend код (web_app.py)
- Структуру API
- Логику генерации

Подробности: см. `DEPLOY_TELEGRAM_DOWNLOAD_FIX.md`
