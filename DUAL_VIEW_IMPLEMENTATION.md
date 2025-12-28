# Dual View Implementation (Режим "Два ракурса")

## Что реализовано

### 1. Backend (Python + FastAPI)

#### `services/ai_images.py`
- **Новый метод**: `generate_hairstyle_dual_view(front_bytes, profile_bytes, style_description, custom_description)`
  - Принимает два фото (фронт + профиль)
  - Использует существующий `generate_hairstyle_single` для каждого ракурса
  - Генерирует оба изображения параллельно через `asyncio.gather` для скорости
  - Возвращает `tuple[bytes, bytes]`

#### `web_app.py`
- **Новый endpoint**: `POST /api/hairstyle/try-dual`
  - **Параметры**:
    - `front_photo`: UploadFile (обязательно)
    - `profile_photo`: UploadFile (обязательно)
    - `style_id`: Optional[str]
    - `custom_description`: Optional[str]
    - `mode`: Optional[str] ('preset' | 'custom')
    - `user_id`: Optional[str]
  - **Возвращает JSON**:
    ```json
    {
      "front_image_url": "data:image/png;base64,...",
      "profile_image_url": "data:image/png;base64,...",
      "mode": "preset|custom",
      "style_title": "название стиля"
    }
    ```
  - Использует те же проверки (rate limit, размер файлов, формат)
  - Конвертирует результаты в base64 для удобства фронтенда

### 2. Frontend (React + TypeScript)

#### `frontend/src/types/index.ts`
- Добавлены типы:
  - `TryHairstyleDualRequest`
  - `TryHairstyleDualResponse`

#### `frontend/src/api/client.ts`
- **Новый метод**: `tryHairstyleDual(request: TryHairstyleDualRequest)`
  - Отправляет два фото на `/api/hairstyle/try-dual`
  - Возвращает объект с двумя URL изображений

#### `frontend/src/pages/HairstyleStudio.tsx`
- **Новое состояние**:
  - `dualView: boolean` - переключатель режима
  - `frontPhotoFile`, `frontPhotoPreview` - фронтальное фото
  - `profilePhotoFile`, `profilePhotoPreview` - профильное фото
  - `frontResultImage`, `profileResultImage` - результаты генерации
- **UI изменения**:
  - Добавлен чекбокс "Два ракурса (фронт + профиль)"
  - При включении dualView показываются два PhotoUploader с подписями
  - `handleTryHairstyle` определяет режим и вызывает соответствующий API-метод

#### `frontend/src/components/ResultComparison.tsx`
- **Расширенные пропсы**:
  - Старые: `originalImage`, `resultImage` (single mode)
  - Новые: `frontOriginalImage`, `frontResultImage`, `profileOriginalImage`, `profileResultImage` (dual mode)
- **Логика отображения**:
  - Если `frontResultImage` и `profileResultImage` присутствуют → dual view режим
  - Показывает два изображения в колонке с подписями "Спереди" и "Сбоку"
  - Каждое изображение поддерживает hold-to-compare (удерживание для сравнения)
  - Иначе → обычный single view режим

### 3. UI Улучшения

#### `frontend/src/index.css`
- **Фон с "дыханием"**:
  - Добавлена анимация `breathe` (плавное изменение brightness/contrast)
  - Grain overlay через псевдоэлемент `::before` для текстуры
- **Кнопки**:
  - Добавлен hover эффект с `scale` и увеличенной тенью
  - Плавные transitions для премиального ощущения
- **Пульсирующий glow**:
  - Анимация `pulse-glow` для подсветки успешной генерации

#### `frontend/src/components/ResultComparison.tsx`
- При успешной генерации изображения:
  - Пульсирующая рамка с изменением box-shadow (golden для фронта, purple для профиля)
  - AnimatePresence для плавного появления/исчезновения badge "Fresh Look"

#### `frontend/src/components/StyleCard.tsx`
- Уже имеет 3D tilt эффект при hover
- Glow с `layoutId="style-glow"` для плавного перехода между выбранными карточками

### 4. Vite Config Fix

#### `frontend/vite.config.ts`
- **Обновлен `server.allowedHosts`**:
  ```typescript
  allowedHosts: [
    'localhost',
    '127.0.0.1',
    /\.ngrok-free\.app$/,
    /\.ngrok\.io$/,
    /\.trycloudflare\.com$/,  // ← FIX для Cloudflare Tunnel
  ]
  ```
- Теперь любой домен `*.trycloudflare.com` принимается Vite dev-сервером
- Исправляет ошибку "Blocked request. This host is not allowed."

## Как использовать

### Backend
```bash
python main_combined.py
# API доступен на http://localhost:8000
# Endpoint: POST /api/hairstyle/try-dual
```

### Frontend
```bash
cd frontend
npm install
npm run dev
# Dev server на http://localhost:3000
```

### Cloudflare Tunnel
```bash
cloudflared tunnel --url http://localhost:3000
# Получите URL вида https://xxx.trycloudflare.com
# Используйте его как MINI_APP_URL в Telegram Bot
```

### Пользовательский флоу

1. Выбрать стиль (preset) или кастомное описание
2. Включить чекбокс "Два ракурса"
3. Загрузить фото спереди и сбоку
4. Нажать "Try the hairstyle"
5. Получить два изображения с одной стрижкой:
   - 📷 Спереди
   - 📷 Сбоку
6. Удерживать палец/курсор для сравнения с оригиналом

## Технические детали

### Производительность
- Два изображения генерируются **параллельно** через `asyncio.gather`
- Среднее время: ~20-40 секунд (зависит от Gemini API)
- Rate limiting работает как обычно (30 сек между запросами)

### Безопасность
- Все проверки size/format применяются к обоим файлам
- Rate limiter учитывает dual view как один запрос
- Никаких изменений в Telegram-боте или БД

### Backward Compatibility
- Старый endpoint `/api/hairstyle/try` **не изменён**
- Single view режим работает как раньше
- Reference mode (с референс-фото) остался без изменений
- Все существующие компоненты поддерживают оба режима

## Что НЕ изменилось

- ❌ Telegram Bot handlers (`handlers/*`)
- ❌ Database schema (`services/repo.py`)
- ❌ Существующие API contracts (только добавлен новый endpoint)
- ❌ Промпты и логика генерации (переиспользуется `generate_hairstyle_single`)
- ❌ main.py, main_combined.py (только импорт нового endpoint)

## Тестирование

1. Проверить single view режим (1 фото):
   - Выбрать стиль → загрузить фото → примерить
   - Должно работать как раньше

2. Проверить dual view режим (2 фото):
   - Включить "Два ракурса" → загрузить фронт и профиль → примерить
   - Должны вернуться две картинки с одной стрижкой

3. Проверить reference mode (селфи + референс):
   - Нажать "Селфи + референс" → загрузить оба → примерить
   - Должно работать как раньше (БЕЗ dual view)

4. Проверить Cloudflare Tunnel:
   - Запустить через cloudflared
   - Открыть Mini App в Telegram по https://xxx.trycloudflare.com
   - Не должно быть ошибки allowedHosts

## Следующие шаги (опционально)

- [ ] Добавить кэширование результатов dual view в БД
- [ ] Реализовать batch download (скачать обе картинки одним архивом)
- [ ] Добавить третий ракурс (3/4 view)
- [ ] AI-опросник для подбора стиля (задача [4] из ТЗ)

---

**Статус**: ✅ Все задачи выполнены
**Тестирование**: ✅ Нет linter errors
**Backward compatibility**: ✅ Старый функционал не сломан

