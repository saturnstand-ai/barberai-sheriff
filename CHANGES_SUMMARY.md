# Итоговая сводка изменений

## ✅ Выполнено

### 1. Telegram Cache Bust
**Файлы:**
- `config.py` - добавлен `APP_VERSION = "20250101_1"`
- `handlers/start.py` - все WebApp URLs теперь с `?v={APP_VERSION}`

**Что изменилось:**
- При каждом открытии WebApp из Telegram добавляется query параметр `?v=20250101_1`
- Telegram не кэширует старую версию фронтенда
- Для обновления: измени `APP_VERSION` в `config.py` и передеплой

### 2. Кнопка "Сохранить в Telegram"
**Файлы:**
- `web_app.py` - новый endpoint `POST /api/generated/{image_id}/send-to-telegram`
- `frontend/src/api/client.ts` - функция `sendGeneratedToTelegram(imageId)`
- `frontend/src/pages/HairstyleStudio.tsx` - патч применён

**Что изменилось:**
- **В Telegram WebApp**: кнопка "Сохранить в Telegram" → отправляет файл с watermark в чат с ботом
- **В обычном браузере**: кнопка "Скачать" → скачивает файл через `/download` endpoint
- Endpoint проверяет Telegram auth (initData) и получает user_id
- Использует Bot API sendDocument для отправки файла с watermark

### 3. Акции - фото доминирует
**Файлы:**
- `frontend/src/pages/PromotionsPage.tsx`

**Что изменилось:**
- Вертикальные карточки (фото сверху, текст снизу)
- Фото: 224px высота (h-56), на всю ширину
- Заголовок: text-2xl (крупнее)
- Цена: text-4xl (очень крупная)
- Минимум текста, акцент на фото

---

## Список всех изменённых файлов

### Backend (3 файла)
1. ✅ `config.py` - APP_VERSION для cache busting
2. ✅ `handlers/start.py` - WebApp URLs с version
3. ✅ `web_app.py` - endpoint send-to-telegram

### Frontend (3 файла)
4. ✅ `frontend/src/api/client.ts` - sendGeneratedToTelegram()
5. ✅ `frontend/src/pages/HairstyleStudio.tsx` - патч применён (handleDownload + handleSendToTelegram)
6. ✅ `frontend/src/pages/PromotionsPage.tsx` - вертикальные карточки

### Документация
7. ✅ `DEPLOY.md` - полная инструкция деплоя
8. ✅ `CHANGES_SUMMARY.md` - эта сводка

---

## Что конкретно поменялось

### config.py
```python
# Добавлено:
APP_VERSION: str = "20250101_1"  # Формат: YYYYMMDD_N
```

### handlers/start.py
```python
# Добавлено:
from config import config
MINIAPP_URL_WITH_VERSION = f"{MINIAPP_URL}?v={config.APP_VERSION}"

# Изменено: все WebAppInfo(url=...) теперь используют MINIAPP_URL_WITH_VERSION
```

### web_app.py
```python
# Добавлено:
@app.post("/api/generated/{image_id}/send-to-telegram")
async def send_generated_to_telegram(
    image_id: str,
    telegram_user: Optional[Dict] = Depends(require_telegram_user),
):
    # Получает изображение
    # Добавляет watermark
    # Отправляет через Bot API sendDocument
    # Возвращает {success: true}
```

### frontend/src/api/client.ts
```typescript
// Добавлено:
async sendGeneratedToTelegram(imageId: string): Promise<{ success: boolean; message: string }> {
  const response = await this.client.post(`/generated/${imageId}/send-to-telegram`);
  return response.data;
}
```

### frontend/src/pages/HairstyleStudio.tsx
```typescript
// Изменено handleDownload():
// - Для Telegram: показывает подсказку использовать кнопку "Сохранить в Telegram"
// - Для браузера: скачивает через /download endpoint

// Изменено handleSendToTelegram():
// - Использует apiClient.sendGeneratedToTelegram()
// - Не требует user_id (берётся из Telegram auth)
```

### frontend/src/pages/PromotionsPage.tsx
```typescript
// Изменено:
// - Вертикальная карточка: <div className="flex flex-col">
// - Фото: <div className="w-full h-56"> (224px)
// - Заголовок: text-2xl
// - Цена: text-4xl
```

---

## Проверка компиляции

✅ **Backend:**
```bash
python -m py_compile web_app.py      # OK
python -m py_compile config.py       # OK
python -m py_compile handlers/start.py  # OK
```

✅ **Frontend:**
```bash
npm run build  # OK
# Собрано в frontend/dist/
```

---

## Готовые команды деплоя

### PowerShell (локально)
```powershell
cd C:\path\to\ai-barber-bot-sherif
cd frontend\dist
tar -czf ..\frontend-dist.tar.gz *
cd ..\..
scp config.py root@144.31.74.211:/tmp/
scp handlers\start.py root@144.31.74.211:/tmp/
scp web_app.py root@144.31.74.211:/tmp/
scp frontend\frontend-dist.tar.gz root@144.31.74.211:/tmp/
```

### Bash (на сервере)
```bash
ssh root@144.31.74.211
cd /opt/iabarber.sheriff
cp config.py config.py.bak_$(date +%Y%m%d_%H%M%S)
cp handlers/start.py handlers/start.py.bak_$(date +%Y%m%d_%H%M%S)
cp web_app.py web_app.py.bak_$(date +%Y%m%d_%H%M%S)
cp -r frontend/dist frontend/dist.bak_$(date +%Y%m%d_%H%M%S)
cp /tmp/config.py ./
cp /tmp/start.py ./handlers/
cp /tmp/web_app.py ./
rm -rf frontend/dist/*
tar -xzf /tmp/frontend-dist.tar.gz -C frontend/dist/
chown -R caddy:caddy /opt/iabarber.sheriff
find . -type d -name __pycache__ -exec rm -rf {} + 2>/dev/null || true
find . -name "*.pyc" -delete
systemctl restart barberai.service
systemctl status barberai.service --no-pager
curl -I http://localhost:8001/health
```

---

## Проверка после деплоя

### 1. Health Check
```bash
curl -I http://localhost:8001/health
# Ожидается: HTTP/1.1 200 OK
```

### 2. Telegram WebApp
1. Открыть бота: `/start`
2. URL должен содержать `?v=20250101_1`
3. Кнопка "Сохранить в Telegram" (не "Скачать")
4. Файл с watermark приходит в чат

### 3. Браузер
1. Открыть https://sheriff24.ru
2. Кнопка "Скачать"
3. Файл скачивается с watermark

### 4. Акции
1. Фото большие (224px)
2. Вертикальные карточки
3. Цена крупная

---

## Важно

- **Сервис**: `barberai.service` (НЕ iabarber.service)
- **Путь**: `/opt/iabarber.sheriff`
- **APP_VERSION**: Меняй при каждом деплое фронта
- **Watermark**: Автоматически добавляется
- **Никаких секретов**: .env не трогали, токены не выводили

Полная документация в `DEPLOY.md`
