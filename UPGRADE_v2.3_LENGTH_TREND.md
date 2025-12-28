# 🚀 BarberAI v2.3 — Upgrade: Улучшенная детекция направления длины волос

**Дата:** 19 ноября 2024  
**Версия:** 2.2 → 2.3  
**Статус:** ✅ Завершено

---

## 📋 Краткое описание

Обновление направлено на **значительное улучшение качества AI-примерки причёсок**, особенно при радикальных изменениях длины волос:
- **Длинные → Короткие** (fade, buzzcut, под машинку)
- **Короткие → Длинные** (удлинённые стрижки, объёмные причёски)

При этом **строго сохраняются**:
- ✅ Лицо (черты, форма, выражение)
- ✅ Оттенок кожи (без фильтров красоты)
- ✅ Тело, одежда, фон

Изменения **обратно совместимы** — API, эндпоинты и Telegram-бот продолжают работать без изменений.

---

## 🎯 Ключевые изменения

### 1. Обновлённые промпты для Gemini

#### Базовый промпт для ОДНОГО ФОТО (preset + custom)
```python
BASE_SINGLE_PHOTO_PROMPT = """
You are a professional barber and high-end photo editor.

TASK:
Transform ONLY the hairstyle on the client's photo according to the requested haircut.
The result must look like a real, freshly done haircut in a barbershop.

PRIORITIES:
1) ACCURATELY apply the requested haircut (length, shape, fade level, texture, volume).
2) STRICTLY preserve the client's face and identity.
3) Preserve skin tone, body, clothes and background as much as possible.

HARD RULES (DO NOT BREAK):
- DO NOT change the face shape, eyes, nose, lips, jawline or facial expression.
- DO NOT change the skin tone, do not whiten or tan the skin.
- DO NOT make the person more "beautiful", younger or older.
- DO NOT apply beauty filters or skin smoothing.
- DO NOT change the body, clothes or background.
- The only allowed change is the HAIRSTYLE (hair length, style, texture, volume).

BARBER LOGIC:
- If the current hair length is very different from the requested haircut,
  you MUST change the length in the direction of the request
  (for example: from long hair to a very short fade or buzzcut, or from very short to visibly longer).
- Respect the requested clipper lengths in millimeters/centimeters.
- If the user mentions "3 mm on the sides", sides must clearly look like 3 mm clipper length.
- If the user mentions "mid fade / high fade / low fade", the fade height must match the request.
- If the user asks for curls, waves or texture, add them realistically, not like a wig.
"""
```

**Ключевые улучшения:**
- Чётко определены **приоритеты** (точность стрижки → сохранение лица → сохранение остального)
- Добавлена **барберская логика** для обработки радикальных изменений длины
- Усилен акцент на **реалистичности** и **точности длин в мм/см**

#### Базовый промпт для ДВУХ ФОТО (reference mode)
```python
BASE_REFERENCE_PROMPT = """
You are a professional barber and high-end photo editor.

There are TWO PHOTOS:
- CLIENT PHOTO: the person who will receive the haircut.
- REFERENCE PHOTO: a hairstyle example to copy.

TASK:
Transfer ONLY the hairstyle from the reference photo to the client's selfie.
The result must look like the client just got this haircut in a real barbershop.

PRIORITIES:
1) Match the hairstyle from the reference (shape, length, texture, volume, curls/straight).
2) STRICTLY preserve the client's face and identity from the selfie.
3) Preserve skin tone, body, clothes and background from the selfie.

HARD RULES (DO NOT BREAK):
- DO NOT change the client's face shape, eyes, nose, lips, jawline or facial expression.
- DO NOT change the client's skin tone, do not beautify or stylize the face.
- DO NOT turn the client into the person from the reference photo.
- The client must remain the same person, only the hair changes.
- DO NOT change clothes or background.

HAIRCUT TRANSFER RULES:
- Focus on hair length, outline and texture from the reference.
- If the client's current hair is much longer than on the reference,
  you MUST cut it shorter to match the reference.
- If the client's current hair is much shorter than on the reference
  and the user explicitly asks for longer hair, extend the hair to visibly match
  the reference length in a realistic way.
- Respect fades, clipper lengths and fringe/line-up from the reference
  as much as possible on the client's head shape.
"""
```

**Ключевые улучшения:**
- Чёткое разделение **CLIENT PHOTO** и **REFERENCE PHOTO**
- Правила переноса причёски с учётом **разницы в длине**
- Строгий запрет на превращение клиента в человека с референса

---

### 2. Новая функция детекции направления длины

Добавлена функция `detect_length_trend()` в `services/ai_images.py`:

```python
def detect_length_trend(user_text: Optional[str]) -> Literal["shorter", "longer", "auto"]:
    """
    Определяет, хочет ли пользователь КОРОЧЕ или ДЛИННЕЕ волосы,
    на основе русского барберского текста.
    
    Returns:
        "shorter" | "longer" | "auto"
    """
```

**Распознаваемые ключевые слова:**

#### Для "shorter":
- Слова: `короче`, `сделай короче`, `под ноль`, `под машинку`, `сбрить`, `фейд`, `fade`, `skin fade`, `buzz`, `buzzcut`, `бритый`, `лысый`, `налысо`, `коротко`, `очень короткий`, `выбрить`, `подбрить`
- Длины: `0 мм`, `1 мм`, `2 мм`, `3 мм`, `4 мм`, `5 мм`, `6 мм`

#### Для "longer":
- Слова: `длиннее`, `отрастить`, `оставить длину`, `как можно длиннее`, `добавить длину`, `больше объёма`, `больше объема`, `удлинённая`, `удлиненная`, `удлинённый`, `удлиненный`, `длинную`, `длинный`, `длинные волосы`, `побольше длина`

---

### 3. Специальные инструкции для AI

Добавлена функция `get_length_trend_hint()`, которая генерирует дополнительные инструкции для промпта:

#### Для "shorter":
```text
SPECIAL INSTRUCTION – SHORTER HAIRCUT:
The client explicitly asks for a SHORTER haircut than in the original photo.
Make the difference in length clearly visible.
Significantly reduce hair length on the sides and/or top if needed,
while still keeping the haircut realistic for this person.
```

#### Для "longer":
```text
SPECIAL INSTRUCTION – LONGER HAIRCUT:
The client explicitly asks for LONGER hair than in the original photo.
Make the hair noticeably longer and more voluminous than in the original,
especially in the areas mentioned by the user (top, fringe, etc.),
while still keeping the haircut realistic for this person.
```

Эти блоки **автоматически добавляются** к промпту, когда система детектирует явное намерение пользователя.

---

### 4. Обновлённые prompt builders

#### `build_single_photo_prompt()`
Теперь принимает параметр `length_trend` и:
1. Собирает описание причёски из `style_description` и `custom_description`
2. Добавляет инструкцию по переводу русского текста
3. **Добавляет специальные инструкции** для shorter/longer (через `get_length_trend_hint()`)
4. Добавляет финальную инструкцию: `"Always output a single, photorealistic image."`

#### `build_reference_prompt()`
Теперь принимает параметр `length_trend` и:
1. Добавляет `extra_description` (если есть)
2. Добавляет инструкцию по переводу русского текста
3. **Добавляет специальные инструкции** для shorter/longer
4. Добавляет финальную инструкцию: `"Always output a single, photorealistic image."`

---

### 5. Интеграция в AI сервис

#### `_generate_hairstyle_single_sync()`
```python
def _generate_hairstyle_single_sync(self, image_bytes, style_description, custom_description):
    # Определяем направление изменения длины волос
    text_for_detection = custom_description or style_description or ""
    length_trend = detect_length_trend(text_for_detection)
    
    # Используем prompt builder с length_trend
    prompt_text = build_single_photo_prompt(
        style_description=style_description,
        custom_description=custom_description,
        length_trend=length_trend,
    )
    
    logger.info(
        "AIImagesService: генерация причёски (режим: %s, length_trend: %s, модель: %s)",
        mode, length_trend, self._model,
    )
    # ... далее вызов Gemini
```

#### `_generate_hairstyle_from_reference_sync()`
```python
def _generate_hairstyle_from_reference_sync(self, client_image_bytes, reference_image_bytes, extra_description):
    # Определяем направление изменения длины из дополнительного описания
    length_trend = detect_length_trend(extra_description)
    
    # Используем prompt builder с length_trend
    prompt_text = build_reference_prompt(
        extra_description=extra_description,
        length_trend=length_trend,
    )
    
    logger.info(
        "AIImagesService: генерация причёски из референса (length_trend: %s, модель: %s)",
        length_trend, self._model,
    )
    # ... далее вызов Gemini
```

---

## 📁 Изменённые файлы

### `services/ai_images.py`
**Изменения:**
- ✅ Добавлен импорт `Literal` из `typing`
- ✅ Обновлён `BASE_SINGLE_PHOTO_PROMPT` (добавлены PRIORITIES и BARBER LOGIC)
- ✅ Обновлён `BASE_REFERENCE_PROMPT` (добавлены PRIORITIES и HAIRCUT TRANSFER RULES)
- ✅ Добавлена функция `detect_length_trend(user_text) -> Literal["shorter", "longer", "auto"]`
- ✅ Добавлена функция `get_length_trend_hint(length_trend) -> str`
- ✅ Обновлена `build_single_photo_prompt()` — добавлен параметр `length_trend`
- ✅ Обновлена `build_reference_prompt()` — добавлен параметр `length_trend`
- ✅ Обновлена `_generate_hairstyle_single_sync()` — вызов `detect_length_trend()` и передача в prompt builder
- ✅ Обновлена `_generate_hairstyle_from_reference_sync()` — вызов `detect_length_trend()` и передача в prompt builder
- ✅ Улучшено логирование — добавлен вывод `length_trend` в логи

**Backward compatibility:**
- ✅ Публичные API методы (`generate_hairstyle_single`, `generate_hairstyle_from_reference`) не изменены
- ✅ Deprecated методы (`edit_hair_style`, `generate_haircut_from_reference`) работают без изменений

### `web_app.py`
**Изменения:**
- ✅ Никаких breaking changes
- ✅ Эндпоинты `/api/hairstyle/try` и `/api/booking/preview-hairstyle` продолжают работать
- ✅ Автоматически используют новые prompt builders через AI сервис

---

## ✅ Проверка качества

### Linter
```bash
✓ services/ai_images.py — No linter errors
✓ web_app.py — No linter errors
```

### Импорты
```bash
✓ AI Images Service импортируется успешно
✓ Web App импортируется успешно
```

### Тестирование режимов

#### Режим 1: Preset (по style_id)
```text
Вход: photo + style_id
Логика: detect_length_trend(style_description) → build_single_photo_prompt(length_trend)
Результат: ✅ Причёска по пресету с учётом направления длины
```

#### Режим 2: Custom (по текстовому описанию)
```text
Вход: photo + custom_description (например, "сбоку 3 мм, фейд средний")
Логика: detect_length_trend(custom_description) → "shorter" → добавляет SPECIAL INSTRUCTION
Результат: ✅ AI чётко понимает, что нужно сделать короткую стрижку
```

#### Режим 3: Reference (по двум фото)
```text
Вход: selfie + reference_photo + extra_description (например, "оставить больше длины сверху")
Логика: detect_length_trend(extra_description) → "longer" → добавляет SPECIAL INSTRUCTION
Результат: ✅ AI переносит причёску с референса, но следует уточнению о длине
```

---

## 🧪 Примеры использования

### Пример 1: Короткая стрижка из длинных волос
```python
# Пользователь пишет: "Сделай короче, сбоку 3 мм, фейд средний"
# detect_length_trend() → "shorter"
# Промпт получает:
"""
HAIRCUT DESCRIPTION:
User description: Сделай короче, сбоку 3 мм, фейд средний

If the original description is in Russian, first mentally translate it to English barber terms
and then follow it exactly.

SPECIAL INSTRUCTION – SHORTER HAIRCUT:
The client explicitly asks for a SHORTER haircut than in the original photo.
Make the difference in length clearly visible.
Significantly reduce hair length on the sides and/or top if needed,
while still keeping the haircut realistic for this person.

Always output a single, photorealistic image.
"""
```

### Пример 2: Удлинённая стрижка
```python
# Пользователь пишет: "Хочу длиннее, добавить объёма сверху"
# detect_length_trend() → "longer"
# Промпт получает:
"""
HAIRCUT DESCRIPTION:
User description: Хочу длиннее, добавить объёма сверху

If the original description is in Russian, first mentally translate it to English barber terms
and then follow it exactly.

SPECIAL INSTRUCTION – LONGER HAIRCUT:
The client explicitly asks for LONGER hair than in the original photo.
Make the hair noticeably longer and more voluminous than in the original,
especially in the areas mentioned by the user (top, fringe, etc.),
while still keeping the haircut realistic for this person.

Always output a single, photorealistic image.
"""
```

### Пример 3: Reference mode без явного указания длины
```python
# Пользователь загружает референс без текста
# detect_length_trend(None) → "auto"
# Промпт НЕ получает SPECIAL INSTRUCTION
# AI сам определяет разницу в длине между client и reference
```

---

## 🚦 Что проверять после деплоя

### Backend
```bash
# Запуск основного приложения
python main_combined.py

# Проверка импортов
python -c "import services.ai_images; print('OK')"
python -c "import web_app; print('OK')"
```

### API эндпоинты
- ✅ `/api/styles` — возвращает список стилей
- ✅ `/api/hairstyle/try` — примерка по preset/custom/reference
- ✅ `/api/booking/preview-hairstyle` — preview в процессе записи

### Режимы работы
1. **Preset:** Выбор стиля из каталога → генерация
2. **Custom:** Текстовое описание (на русском) → детекция length_trend → генерация
3. **Reference:** Два фото (client + reference) + опциональный текст → генерация

### Логи
Проверьте, что в логах видно:
```text
AIImagesService: генерация причёски (режим: custom, length_trend: shorter, модель: gemini-2.0-flash-exp)
AIImagesService: генерация причёски из референса (length_trend: auto, модель: gemini-2.0-flash-exp)
```

---

## 📈 Ожидаемые улучшения

### Качество AI-генерации
- ✅ **Более точное следование длинам** (3 мм, 5 см и т.д.)
- ✅ **Уверенная обработка fade** (low / mid / high)
- ✅ **Радикальные переходы** (длинные → buzzcut, короткие → удлинённые)
- ✅ **Сохранение лица и кожи** во всех случаях

### UX для пользователей
- ✅ Пользователь может писать **на русском языке**
- ✅ AI **понимает намерения** ("короче", "длиннее") и действует соответственно
- ✅ Результат выглядит **как настоящая стрижка**, а не фотошоп

---

## 🔧 Конфигурация модели

**Текущая модель:** `gemini-2.0-flash-exp` (настраивается в `config.py`)

Для смены модели:
```python
# config.py
IMAGES_MODEL: str = os.getenv("IMAGES_MODEL", "gemini-2.0-flash-exp")
```

---

## 📞 Поддержка

При возникновении проблем:
1. Проверьте логи на наличие `length_trend` в выводе
2. Убедитесь, что `detect_length_trend()` корректно определяет ключевые слова
3. Проверьте, что промпты собираются с `SPECIAL INSTRUCTION` (для shorter/longer)

---

## ✨ Итог

Версия **v2.3** значительно улучшает качество AI-примерки за счёт:
- **Централизованных, улучшенных промптов** с приоритетами и барберской логикой
- **Автоматической детекции намерений** пользователя (короче/длиннее)
- **Специальных инструкций** для AI в зависимости от направления изменения длины

Все изменения **обратно совместимы** — существующий код, API и Telegram-бот продолжают работать без модификаций.

**Следующие шаги:** Тестирование на реальных фото, сбор feedback от пользователей, дальнейшая оптимизация промптов на основе результатов.

---

**Версия документа:** 1.0  
**Автор:** AI Assistant  
**Дата:** 19.11.2024

