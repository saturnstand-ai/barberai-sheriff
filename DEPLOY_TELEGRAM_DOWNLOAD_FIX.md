# Telegram WebApp Download Fix - Deployment Guide

## Проблема
В Telegram WebView blob URLs (`blob:...`) не работают. Кнопка "Скачать" пыталась открыть blob URL через `Telegram.WebApp.openLink()`, что приводило к ошибке "Не удалось открыть изображение".

## Решение
Изменена логика скачивания:
- **Для Telegram WebApp**: используется server URL (`/api/generated/{image_id}`) вместо blob URL
- **Для обычного браузера**: сохранён текущий механизм скачивания через blob

## Изменённые файлы

### 1. `frontend/src/api/client.ts`
**Что изменено:**
- Функция `tryHairstyle()` теперь возвращает дополнительное поле `serverImageUrl`
- `serverImageUrl` строится из `generatedImageId`: `${window.location.origin}/api/generated/${generatedImageId}`
- Blob URL (`imageUrl`) сохранён для быстрого preview в UI

**Изменения:**
```typescript
// Было:
return { imageUrl, imageBlob: blob, generatedImageId };

// Стало:
let serverImageUrl: string | undefined;
if (generatedImageId) {
  serverImageUrl = `${window.location.origin}/api/generated/${generatedImageId}`;
}
return { imageUrl, serverImageUrl, imageBlob: blob, generatedImageId };
```

### 2. `frontend/src/pages/HairstyleStudio.tsx`
**Что изменено:**
- Добавлен state `serverImageUrl` для хранения server URL
- Функция `handleDownload()` переписана:
  - Для Telegram: использует `serverImageUrl` или строит URL из `generatedImageId`
  - Для браузера: использует blob для скачивания (как раньше)
- Функция `resetFlow()` очищает `serverImageUrl`

**Изменения:**
```typescript
// 1. Добавлен state
const [serverImageUrl, setServerImageUrl] = useState<string | null>(null);

// 2. Сохранение serverImageUrl после генерации
const { imageUrl, serverImageUrl: serverUrl, imageBlob, generatedImageId: imgId } = await apiClient.tryHairstyle({...});
setServerImageUrl(serverUrl || null);

// 3. Логика handleDownload для Telegram
if (isTelegramWebApp) {
  let downloadUrl: string | null = null;
  
  if (serverImageUrl) {
    downloadUrl = serverImageUrl;
  } else if (generatedImageId) {
    downloadUrl = `${window.location.origin}/api/generated/${generatedImageId}`;
  }
  
  window.Telegram?.WebApp?.openLink?.(downloadUrl, { try_instant_view: false });
}
```

### 3. `web_app.py` (без изменений)
Backend endpoint `/api/generated/{image_id}` уже существует и работает корректно:
- Возвращает JPEG изображение
- Заголовки: `Content-Type: image/jpeg`, `Content-Disposition: inline`
- Cache-Control: 24 часа

## Тестирование

### Локальное тестирование
```bash
# 1. Проверить endpoint
curl -I http://127.0.0.1:8001/api/generated/<test_image_id>

# Ожидаемый ответ:
# HTTP/1.1 200 OK
# content-type: image/jpeg
# content-disposition: inline; filename=hairstyle_<id>.jpg
```

### Тестирование в Telegram
1. Открыть mini-app в Telegram
2. Сгенерировать причёску
3. Нажать кнопку "Скачать"
4. Должно открыться изображение в браузере (не blob URL)
5. Долгое нажатие на изображение → "Сохранить изображение"

## Команды деплоя

### 1. Сборка фронтенда
```bash
cd frontend
npm ci
npm run build
```

### 2. Упаковка dist
```bash
cd ..
tar -czf frontend-dist.tar.gz -C frontend/dist .
```

### 3. Загрузка на сервер
```bash
scp frontend-dist.tar.gz user@server:/tmp/
```

### 4. Распаковка на сервере
```bash
ssh user@server
cd /opt/iabarber.sheriff/frontend
rm -rf dist
mkdir -p dist
cd dist
tar -xzf /tmp/frontend-dist.tar.gz
rm /tmp/frontend-dist.tar.gz
```

### 5. Перезапуск сервиса
```bash
sudo systemctl restart iabarber.service
sudo systemctl status iabarber.service
```

### 6. Проверка логов
```bash
sudo journalctl -u iabarber.service -f
```

## Проверка после деплоя

1. **Проверить endpoint:**
   ```bash
   curl -I https://your-domain.com/api/generated/<test_id>
   ```

2. **Проверить в Telegram:**
   - Открыть mini-app
   - Сгенерировать причёску
   - Нажать "Скачать"
   - Убедиться, что открывается http(s) URL, а не blob:

3. **Проверить в браузере:**
   - Открыть mini-app в обычном браузере
   - Сгенерировать причёску
   - Нажать "Скачать"
   - Убедиться, что файл скачивается

## Откат (если что-то пошло не так)

```bash
# На сервере
cd /opt/iabarber.sheriff/frontend
rm -rf dist
tar -xzf /path/to/backup/frontend-dist-backup.tar.gz
sudo systemctl restart iabarber.service
```

## Технические детали

### Почему blob URLs не работают в Telegram?
Telegram WebView имеет ограничения безопасности, которые блокируют blob: и data: URLs в `openLink()`. Только http(s) URLs работают корректно.

### Почему мы сохраняем blob для preview?
- Blob URL (`URL.createObjectURL`) создаётся мгновенно и не требует сетевого запроса
- Используется для быстрого отображения результата в UI
- Для скачивания в Telegram используется server URL

### Производительность
- Server URL создаётся только если есть `generatedImageId`
- Изображение кэшируется на сервере (24 часа)
- Нет дополнительной нагрузки на сервер при preview (используется blob)

## Безопасность
- НЕ трогали .env, токены, ключи
- НЕ меняли backend логику (только фронтенд)
- Endpoint `/api/generated/{image_id}` уже существовал и защищён

## Контрольный список
- [x] Изменён `frontend/src/api/client.ts`
- [x] Изменён `frontend/src/pages/HairstyleStudio.tsx`
- [x] Backend endpoint проверен (без изменений)
- [x] TypeScript компилируется без ошибок
- [ ] Фронтенд собран (`npm run build`)
- [ ] Загружено на сервер
- [ ] Сервис перезапущен
- [ ] Протестировано в Telegram
- [ ] Протестировано в браузере
