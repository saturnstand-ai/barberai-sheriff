# Нормализация справочников и интеграция Pexels

## Что реализовано

### 1. Нормализация справочников

#### 1.1. Формы лица (8 вариантов)

**Канонический список**:
- **EN значения**: `oval`, `round`, `square`, `rectangular`, `triangle`, `heart`, `diamond`, `pear`
- **RU названия**: Овальное, Круглое, Квадратное, Прямоугольное, Треугольное, Сердцевидное, Ромбовидное, Грушевидное

**Backend** (`web_app.py`):
- Добавлен тип `FaceShape = Literal["oval", "round", "square", "rectangular", "triangle", "heart", "diamond", "pear"]`
- `HairQuizAnswers.face_shape: FaceShape` - строгая типизация

**Frontend** (`frontend/src/types/index.ts`):
- Добавлен тип `FaceShape` с теми же значениями
- `HairQuizAnswers.face_shape: FaceShape` - строгая типизация

**UI** (`frontend/src/pages/HairQuizPage.tsx`):
- Обновлён вопрос "Форма лица" - теперь 8 вариантов с правильными EN значениями и RU названиями

#### 1.2. Типы волос (5 вариантов)

**Канонический список**:
- **EN значения**: `straight`, `wavy`, `curly`, `coily`, `afro`
- **RU названия**: Прямые, Волнистые, Вьющиеся, Кудрявые, Очень кудрявые / афро

**Backend** (`web_app.py`):
- Добавлен тип `HairType = Literal["straight", "wavy", "curly", "coily", "afro"]`
- `HairQuizAnswers.hair_type: HairType` - строгая типизация

**Frontend** (`frontend/src/types/index.ts`):
- Добавлен тип `HairType` с теми же значениями
- `HairQuizAnswers.hair_type: HairType` - строгая типизация

**UI** (`frontend/src/pages/HairQuizPage.tsx`):
- Обновлён вопрос "Тип волос" - теперь 5 вариантов (убраны "Жёсткие" и "Мягкие")

---

### 2. Обновление промпта Grok

**Файл**: `services/hair_quiz_ai.py`

**Изменения**:
1. **Явное описание входных данных**:
   - `face_shape ∈ {oval, round, square, rectangular, triangle, heart, diamond, pear}`
   - `hair_type ∈ {straight, wavy, curly, coily, afro}`
   - Инструкция: не менять эти значения

2. **Обновлённый формат ответа**:
   ```json
   {
     "variants": [
       {
         "id": "snake_case_slug",
         "title": "название на русском",
         "description": "описание на русском",
         "image_prompt_en": "prompt для Gemini",
         "tags": ["tag1", "tag2"],
         "reference_query": "мужская стрижка [название] вид спереди барбершоп"
       }
     ]
   }
   ```

3. **Новые требования**:
   - `id`: snake_case, только латинские буквы и подчёркивания
   - `tags`: массив коротких русских слов (2-4 тега)
   - `reference_query`: осмысленный запрос для поиска фото в Pexels

4. **Улучшенная обработка ошибок**:
   - Аккуратный парсинг JSON с обработкой `JSONDecodeError`
   - Логирование без чувствительных данных
   - Возврат понятных ошибок пользователю

---

### 3. Интеграция Pexels API

#### 3.1. Config

**Файл**: `config.py`
- Добавлены: `PEXELS_API_KEY`, `PEXELS_API_BASE_URL`

#### 3.2. Pexels Client

**Файл**: `services/pexels_client.py` (новый)

**Функция**: `async search_haircut_image(query: str) -> Optional[str]`

**Функционал**:
- Принимает текстовый запрос (например, "мужская стрижка андеркат вид спереди")
- Вызывает Pexels API `/search` с параметрами:
  - `query`: поисковый запрос
  - `per_page`: 1 (только первое фото)
  - `orientation`: portrait (вертикальная ориентация)
- Возвращает URL изображения (large или medium размер)
- Обрабатывает ошибки (timeout, network, HTTP errors)
- **Важно**: не логирует `PEXELS_API_KEY`

#### 3.3. Интеграция в HairQuizAI

**Файл**: `services/hair_quiz_ai.py`

**Метод**: `_enrich_with_pexels_images(variants: List[Dict]) -> List[Dict]`

**Логика**:
1. Для каждого варианта от Grok:
   - Берёт `reference_query` из ответа (если есть)
   - Если нет - формирует fallback: `f"мужская стрижка {title} барбершоп"`
2. Вызывает `search_haircut_image(reference_query)`
3. Добавляет `reference_image_url` в вариант (если найдено)
4. Возвращает обогащённый список вариантов

**Вызов**: Автоматически после получения ответа от Grok, перед возвратом результата

---

### 4. Обновление Pydantic схем

**Файл**: `web_app.py`

**Изменения**:
- `HairQuizVariant.tags: List[str]` (было `short_tags`)
- `HairQuizVariant.reference_image_url: Optional[str] = None` (новое поле)
- Обратная совместимость: поддержка `short_tags` в парсинге (fallback на `tags`)

---

### 5. Frontend: отображение картинок

#### 5.1. Типы

**Файл**: `frontend/src/types/index.ts`

**Изменения**:
- `HairQuizVariant.tags: string[]` (было `short_tags`)
- `HairQuizVariant.reference_image_url?: string | null` (новое поле)

#### 5.2. UI

**Файл**: `frontend/src/pages/HairQuizPage.tsx`

**Изменения**:
- Если `variant.reference_image_url` присутствует:
  - Показывается изображение в верхней части карточки
  - Высота: `h-48` (192px)
  - `object-fit: cover` для правильного масштабирования
  - Градиент overlay для читаемости текста
  - Плавная анимация появления (`framer-motion`)
- Используется `variant.tags` вместо `short_tags`
- Структура карточки:
  ```
  [изображение (если есть)]
  [заголовок]
  [описание]
  [теги]
  [кнопка "Примерить на мне"]
  ```

---

## Структура данных

### Входные данные (HairQuizAnswers)

```typescript
{
  face_shape: "oval" | "round" | "square" | "rectangular" | "triangle" | "heart" | "diamond" | "pear",
  hair_type: "straight" | "wavy" | "curly" | "coily" | "afro",
  density: string,
  styling_time: string,
  lifestyle: string,
  boldness_level: string
}
```

### Выходные данные (HairQuizVariant)

```typescript
{
  id: string,                    // snake_case slug
  title: string,                 // название на русском
  description: string,           // описание на русском
  image_prompt_en: string,      // prompt для Gemini
  tags: string[],               // теги на русском
  reference_image_url?: string  // URL изображения из Pexels (опционально)
}
```

---

## Переменные окружения

```env
# OpenRouter (уже было)
OPENROUTER_API_KEY=sk-or-v1-...
OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
OPENROUTER_MODEL=x-ai/grok-4.1-fast:free

# Pexels (новое)
PEXELS_API_KEY=...
PEXELS_API_BASE_URL=https://api.pexels.com/v1
```

**Важно**: `PEXELS_API_KEY` не логируется нигде в коде.

---

## Flow работы

1. Пользователь отвечает на вопросы квиза (8 форм лица, 5 типов волос)
2. Frontend отправляет `HairQuizAnswers` на `/api/hair-quiz/suggest`
3. Backend вызывает Grok через OpenRouter с обновлённым промптом
4. Grok возвращает JSON с вариантами (включая `reference_query`)
5. Backend для каждого варианта:
   - Берёт `reference_query` (или формирует fallback)
   - Вызывает Pexels API через `search_haircut_image()`
   - Добавляет `reference_image_url` в вариант
6. Backend возвращает обогащённые варианты
7. Frontend отображает карточки с изображениями (если есть)
8. Пользователь выбирает вариант → переходит к примерке через Gemini

---

## Что НЕ изменилось

- ❌ Telegram Bot handlers
- ❌ Database schema
- ❌ Существующие режимы примерки (preset/custom/reference/dual-view)
- ❌ Логика генерации Gemini (temperature=0.35 остаётся)
- ❌ Общая структура квиза (6 вопросов, прогресс-бар, анимации)

---

## Тестирование

### Backend
```bash
python main_combined.py
# Проверить: POST /api/hair-quiz/suggest
# Должен возвращать variants с reference_image_url (если PEXELS_API_KEY настроен)
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

### Проверка работы
1. ✅ Вопрос "Форма лица" - 8 вариантов
2. ✅ Вопрос "Тип волос" - 5 вариантов
3. ✅ После квиза показываются карточки с изображениями (если найдены)
4. ✅ Карточки используют `tags` вместо `short_tags`
5. ✅ Кнопка "Примерить на мне" работает как раньше

---

## Статус

✅ Все задачи выполнены  
✅ Нет linter errors  
✅ Backward compatibility сохранена (поддержка `short_tags` в парсинге)  
✅ API ключи не логируются  
✅ Код типобезопасен (TypeScript + Pydantic Literal)

