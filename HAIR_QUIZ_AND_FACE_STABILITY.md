# Hair Quiz & Face Stability Improvements

## Что реализовано

### 1. Улучшение стабильности лиц (фронт + профиль)

#### 1.1. Снижение temperature в Gemini
- **Файл**: `services/ai_images.py`
- **Изменение**: `temperature=1.0` → `temperature=0.35`
- **Места применения**:
  - `_generate_hairstyle_single_sync` (строка ~570)
  - `_generate_hairstyle_from_reference_sync` (строка ~772)
- **Эффект**: Повышение стабильности генерации, уменьшение "пластичности" лиц

#### 1.2. Промпт про идентичность лица
- **Файл**: `services/ai_images.py`
- **Добавлен блок в `BASE_SINGLE_PHOTO_PROMPT`**:
  ```
  GLOBAL IDENTITY CONSISTENCY:
  - The client may upload several photos (front view and profile).
  - Across ALL edited photos the person MUST stay the same identity.
  - Do not change bone structure, nose shape, eyes distance, lips shape or chin proportions.
  - The only allowed difference between photos is the HAIRSTYLE and minor lighting changes.
  - Do not beautify or stylize the face differently between photos.
  ```
- **Эффект**: Gemini теперь жёстче держится за внешность человека при генерации нескольких ракурсов

#### 1.3. Проверка консистентности dual-view
- **Файл**: `services/ai_images.py`
- **Статус**: ✅ Уже реализовано правильно
- `generate_hairstyle_dual_view` передаёт одинаковые `style_description` и `custom_description` в оба вызова `generate_hairstyle_single`

---

### 2. AI-опрос через Grok (OpenRouter)

#### 2.1. Config
- **Файл**: `config.py`
- **Добавлены поля**:
  ```python
  OPENROUTER_API_KEY: str = os.getenv("OPENROUTER_API_KEY", "")
  OPENROUTER_BASE_URL: str = os.getenv("OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1")
  OPENROUTER_MODEL: str = os.getenv("OPENROUTER_MODEL", "x-ai/grok-4.1-fast:free")
  ```

#### 2.2. Сервис HairQuizAI
- **Файл**: `services/hair_quiz_ai.py` (новый)
- **Класс**: `HairQuizAIService`
- **Метод**: `async suggest_haircuts(answers: Dict[str, Any]) -> Dict[str, Any]`
- **Функционал**:
  - Принимает ответы пользователя на 6 вопросов
  - Формирует system_prompt и user_prompt для Grok
  - Вызывает OpenRouter API через `httpx.AsyncClient`
  - Парсит JSON ответ и возвращает варианты стрижек
  - Обрабатывает ошибки (timeout, network, parsing)

#### 2.3. Backend Endpoint
- **Файл**: `web_app.py`
- **Endpoint**: `POST /api/hair-quiz/suggest`
- **Схемы Pydantic**:
  - `HairQuizAnswers` - входные данные
  - `HairQuizVariant` - вариант стрижки
  - `HairQuizResponse` - ответ с вариантами
- **Логика**:
  - Валидация входных данных
  - Вызов `hair_quiz_ai_service.suggest_haircuts()`
  - Защита от ошибок парсинга (возвращает пустой список вместо crash)
  - HTTP 502 при ошибках AI-сервиса

#### 2.4. Frontend типы и API клиент
- **Файл**: `frontend/src/types/index.ts`
- **Добавлены типы**:
  - `HairQuizAnswers`
  - `HairQuizVariant`
  - `HairQuizResponse`
- **Файл**: `frontend/src/api/client.ts`
- **Метод**: `async suggestHaircutsByQuiz(answers: HairQuizAnswers): Promise<HairQuizResponse>`

#### 2.5. UI компонент HairQuizPage
- **Файл**: `frontend/src/pages/HairQuizPage.tsx` (новый)
- **Функционал**:
  - 6 вопросов с вариантами ответов (иконки + текст)
  - Прогресс-бар (вопрос X из Y)
  - Автоматический переход к следующему вопросу после выбора
  - Кнопка "Подобрать стрижки" после последнего вопроса
  - Загрузка (Loader) при запросе к API
  - Отображение результатов (2-3 варианта) с:
    - Названием
    - Описанием
    - Тегами (chip'ы)
    - Кнопкой "Примерить на мне"
  - Анимации (framer-motion): fade, slide, 3D tilt при hover

#### 2.6. Интеграция с HairstyleStudio
- **Файл**: `frontend/src/pages/HairstyleStudio.tsx`
- **Изменения**:
  - Добавлена кнопка "Подбор образа (опрос)" в начало списка опций
  - Состояние `showQuiz` для переключения между квизом и основным экраном
  - Состояние `quizSelectedVariant` для хранения выбранного варианта
  - Метод `handleQuizVariantSelect()`:
    - Устанавливает `customDescription = variant.image_prompt_en`
    - Устанавливает `selectionMode = 'custom'`
    - Закрывает квиз и показывает banner с рекомендацией
  - Banner "Рекомендация AI-барбера" при выбранном варианте из квиза
  - Сброс quiz-состояния в `resetFlow()`

---

## Структура вопросов квиза

1. **Форма лица**: овальное, круглое, квадратное, ромбовидное, продолговатое
2. **Тип волос**: прямые, волнистые, кудрявые, жёсткие, мягкие
3. **Густота волос**: редкие, средние, густые
4. **Время на укладку**: 1-2 минуты, до 5 минут, готов заморачиваться
5. **Стиль жизни**: строгий офис, кэжуал, спорт, творчество
6. **Готовность к экспериментам**: 1-5 (консервативно → максимально)

---

## Формат ответа от Grok

```json
{
  "variants": [
    {
      "id": "string_slug",
      "title": "название на русском",
      "description": "2-3 предложения на русском",
      "image_prompt_en": "подробный prompt на английском для Gemini",
      "short_tags": ["tag1", "tag2"]
    }
  ]
}
```

---

## Flow пользователя

1. Пользователь открывает HairstyleStudio
2. Нажимает "Подбор образа (опрос)"
3. Отвечает на 6 вопросов (автопереход)
4. Нажимает "Подобрать стрижки"
5. Видит 2-3 варианта от AI
6. Выбирает вариант → "Примерить на мне"
7. Возвращается в HairstyleStudio с:
   - Banner "Рекомендация AI-барбера"
   - Установленным `customDescription` из `image_prompt_en`
8. Загружает фото (или фронт+профиль)
9. Нажимает "Try the hairstyle"
10. Получает результат через обычный Gemini flow

---

## Зависимости

- **Новая**: `httpx>=0.25.0` (добавлена в `requirements.txt`)
- **Существующие**: все остальные зависимости без изменений

---

## Переменные окружения (.env)

```env
# OpenRouter (для AI-опроса)
OPENROUTER_API_KEY=sk-or-v1-...
OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
OPENROUTER_MODEL=x-ai/grok-4.1-fast:free
```

**Важно**: Не выводить `OPENROUTER_API_KEY` в логи!

---

## Тестирование

### Backend
```bash
python main_combined.py
# Проверить: http://localhost:8000/docs
# Endpoint: POST /api/hair-quiz/suggest
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

### Проверка работы
1. ✅ Обычные режимы (preset/custom/reference) работают как раньше
2. ✅ Dual-view показывает более стабильные лица (temperature=0.35)
3. ✅ Квиз открывается и работает
4. ✅ Выбранный вариант из квиза применяется к генерации
5. ✅ Все анимации плавные, без дерганий

---

## Что НЕ изменилось

- ❌ Telegram Bot handlers (`handlers/*`)
- ❌ Database schema (`services/repo.py`)
- ❌ Существующие API contracts (только добавлен новый endpoint)
- ❌ Промпты Gemini (только добавлен блок про идентичность)
- ❌ main.py, main_combined.py (работают без изменений)
- ❌ Существующие режимы примерки (preset/custom/reference/dual-view)

---

## Статус

✅ Все задачи выполнены  
✅ Нет linter errors  
✅ Backward compatibility сохранена  
✅ Код типобезопасен (TypeScript + Pydantic)

