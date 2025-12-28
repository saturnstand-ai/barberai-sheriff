# Deployment Guide: Premium UX Fix (Download, Telegram, Watermark, Mobile)

## Изменения

### A) Download - TRY-IN-APP-FIRST Strategy
**Файл**: `frontend/src/lib/telegram.ts`

- Новая стратегия: сначала пробуем blob download внутри приложения
- Если не работает (Telegram WebView блокирует) → fallback на openExternal
- Пользователь НЕ выкидывается из мини-аппы по умолчанию
- Добавлены функции: `hasTelegramWebApp()`, `openTelegramLink()`, `canSendToTelegram()`

### B) Telegram Auth - Multi-Source Support
**Файл**: `web_app.py`

Backend теперь принимает initData из:
1. Header `X-Telegram-InitData` (основной)
2. Header `Authorization: tma <initData>`
3. Query параметр `init_data` (fallback)

Добавлено безопасное логирование (только длина и prefix/suffix).

### C) Watermark - Premium Design
**Файл**: `web_app.py`

- Pill-badge с градиентным фоном (тёмно-коричневый)
- Мягкая тень для глубины
- Золотая обводка
- Адаптивный размер (2.5% от ширины, 16-36px)
- Текст: светло-золотой на тёмном фоне

### D) Mobile UI - Result Screen
**Файл**: `frontend/src/components/ResultComparison.tsx`

- Изображение: max-height 65vh, object-contain
- Кнопки всегда видны (pb-safe)
- Если нет initData → показывается "Открыть в TG" вместо "В Telegram"
- Убраны лишние padding, оптимизировано для Android

## Build Status

```
✅ TypeScript: No errors
✅ Python: No syntax errors
✅ Build time: 16.61s
```

## Изменённые файлы

```
frontend/src/lib/telegram.ts           - Download strategy, new helpers
frontend/src/pages/HairstyleStudio.tsx - handleDownload, handleSendToTelegram
frontend/src/components/ResultComparison.tsx - Mobile UI, conditional buttons
web_app.py                             - Auth multi-source, premium watermark
```

## Команды деплоя

### 1. Сборка фронта (Windows PowerShell)

```powershell
cd frontend
npm run build
```

### 2. Упаковка dist

```powershell
# Создать архив
tar -czf dist.tgz -C dist .

# Или zip
Compress-Archive -Path dist\* -DestinationPath dist.zip -Force
```

### 3. Загрузка на сервер

```powershell
scp dist.tgz root@144.31.74.211:/tmp/
# или
scp dist.zip root@144.31.74.211:/tmp/
```

### 4. Деплой на сервере (SSH)

```bash
ssh root@144.31.74.211

# Backup
cd /opt/iabarber.sheriff/frontend
cp -r dist dist.backup.$(date +%Y%m%d_%H%M%S)

# Распаковка
cd /tmp
tar -xzf dist.tgz -C /opt/iabarber.sheriff/frontend/dist/
# или
unzip -o dist.zip -d /opt/iabarber.sheriff/frontend/dist/
rm dist.tgz  # или dist.zip

# Права
cd /opt/iabarber.sheriff/frontend
chown -R www-data:www-data dist
find dist -type d -exec chmod 750 {} \;
find dist -type f -exec chmod 640 {} \;
chmod g+s dist
```

### 5. Обновление backend (если изменён web_app.py)

```bash
# Загрузить web_app.py
scp web_app.py root@144.31.74.211:/opt/iabarber.sheriff/

# На сервере
ssh root@144.31.74.211
cd /opt/iabarber.sheriff
chown www-data:www-data web_app.py
chmod 640 web_app.py
```

### 6. Перезапуск сервисов

```bash
# Restart backend
systemctl restart barberai.service

# Reload nginx
systemctl reload nginx

# Проверка
systemctl status barberai.service
systemctl status nginx
```

### 7. Cache Bust

```bash
# Обновить APP_VERSION
nano /opt/iabarber.sheriff/config.py
# Изменить: APP_VERSION = "20250101_5"

# Restart
systemctl restart barberai.service
```

## Чек-лист тестов

### Telegram Android

1. **Скачать**:
   - [ ] Открыть мини-аппу из Telegram
   - [ ] Сгенерировать причёску
   - [ ] Нажать "Скачать"
   - [ ] Ожидание: попытка скачать внутри приложения
   - [ ] Если не работает → открывается внешний браузер
   - [ ] Файл скачивается с watermark

2. **В Telegram**:
   - [ ] Нажать "В Telegram"
   - [ ] Ожидание: 200 OK, фото в ЛС с ботом
   - [ ] Caption: "✂️ {style}\n\n💈 Сгенерировано в Sheriff Barbershop AI\n🤖 @Sheriff_AI_bot"

3. **Watermark**:
   - [ ] Pill-badge в правом нижнем углу
   - [ ] Тёмный фон с золотой обводкой
   - [ ] Текст читаемый, не закрывает лицо

### Browser (Chrome/Firefox)

1. **Скачать**:
   - [ ] Открыть https://sheriff24.ru/
   - [ ] Сгенерировать причёску
   - [ ] Нажать "Скачать"
   - [ ] Ожидание: blob download без навигации
   - [ ] Файл: SheriffAI_YYYYMMDD_HHMM.jpg

2. **В Telegram (без initData)**:
   - [ ] Кнопка показывает "Открыть в TG"
   - [ ] При клике → открывается t.me/Sheriff_AI_bot

### Mobile UI

1. **Android Telegram**:
   - [ ] Изображение вписывается в экран (max 65vh)
   - [ ] Кнопки видны, не перекрываются
   - [ ] Нет скачков layout

## Логи для отладки

```bash
# Backend logs
journalctl -u barberai.service -n 100 --no-pager

# Telegram auth debug
journalctl -u barberai.service -n 100 | grep -i "telegram auth"

# Watermark errors
journalctl -u barberai.service -n 100 | grep -i "watermark"

# 401 errors (должно быть меньше)
journalctl -u barberai.service -n 100 | grep -i "401"
```

## Rollback

```bash
# Frontend
cd /opt/iabarber.sheriff/frontend
LATEST_BACKUP=$(ls -t dist.backup.* | head -1)
rm -rf dist
cp -r $LATEST_BACKUP dist
systemctl reload nginx

# Backend
cd /opt/iabarber.sheriff
git checkout web_app.py
systemctl restart barberai.service
```

## Технические детали

### Download Flow

```
1. User clicks "Скачать"
2. downloadFile() tries fetch + blob + a[download].click()
3. If success → toast "Скачивание началось"
4. If blocked (Telegram WebView) → openExternal(url)
5. External browser downloads file
```

### Telegram Auth Flow

```
1. Frontend sends X-Telegram-InitData header (axios interceptor)
2. Backend require_telegram_user() checks:
   - X-Telegram-InitData header
   - Authorization: tma <initData>
   - Query param init_data
3. verify_init_data() validates signature
4. Returns user_id for sendDocument
```

### Watermark Design

```
- Font: DejaVuSans-Bold (fallback chain)
- Size: 2.5% of image width (16-36px)
- Badge: pill shape, dark brown bg (25,20,15,200)
- Border: gold (212,175,55,150), 1px
- Text: light gold (255,248,230)
- Shadow: 4 layers, soft blur
- Position: 3% margin from right-bottom
```
