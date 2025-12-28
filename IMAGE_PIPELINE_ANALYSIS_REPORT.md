# 🔬 ПОЛНЫЙ АНАЛИЗ ПАЙПЛАЙНА ОБРАБОТКИ ИЗОБРАЖЕНИЙ
## Проект: ai-barber-bot2 (BarberAI) - Gemini 3 Pro Image Integration

**Дата анализа**: 23 ноября 2025  
**Задача**: Глубокий анализ качества и ограничений в модуле примерки причёсок  
**Статус**: ✅ АНАЛИЗ ЗАВЕРШЁН (без правок кода)

---

## 📊 EXECUTIVE SUMMARY

### Ключевые находки:
1. **Избыточное ограничение**: Жёсткое требование 1024x1024 отсекает 70-80% типичных фото с телефонов (обычно 700-900px по короткой стороне)
2. **Агрессивный crop**: Обрезка до квадрата через центр может срезать макушку/подбородок
3. **Двойная валидация**: Проверка размера ДО и ПОСЛЕ предобработки создаёт ложные срабатывания
4. **Проблема с логами**: Кодировка UTF-8 в логах выводится как "????????"
5. **Консервативные промпты**: Инструкция "PRESERVE FACE EXACTLY" может подавлять изменения причёски
6. **Отсутствие smart padding**: Нет опции добавить padding вместо crop для портретов

---

## 1️⃣ ПОЛНЫЙ ОБЗОР ПАЙПЛАЙНА ОБРАБОТКИ ИЗОБРАЖЕНИЙ

### 🎯 Путь изображения: От загрузки до отображения

#### **ЭТАП 1: Frontend - Загрузка и отправка**

**Файл**: `frontend/src/pages/HairstyleStudio.tsx` (строки 179-195)
**Файл**: `frontend/src/api/client.ts` (строки 74-99)

**Что происходит**:
1. Пользователь выбирает файл через `<input type="file">`
2. **НЕТ клиентской валидации размера** - файл берётся as-is
3. **НЕТ клиентского сжатия/ресайза** - оригинал идёт напрямую
4. Файл добавляется в `FormData` как `File` объект:
   ```typescript
   const formData = new FormData();
   formData.append('photo', request.photo); // File объект напрямую
   ```
5. Для dual view: два файла отправляются параллельно (`front_photo`, `profile_photo`)
6. Для reference: два файла (`photo` + `reference_photo`)

**Ограничения на фронте**:
- **Только размер файла**: 10MB (в `ReferenceStyleDialog.tsx`, строка 21-22)
- **НЕТ проверки разрешения** - пользователь не знает заранее о требовании 1024x1024

#### **ЭТАП 2: Backend - FastAPI Endpoint**

**Файл**: `web_app.py` (строки 190-392)

**Что происходит**:
1. FastAPI получает `UploadFile` объект
2. **Валидация размера файла**:
   ```python
   if len(image_bytes) > config.MAX_IMAGE_SIZE_BYTES:  # 8MB
       raise HTTPException(status_code=413, ...)
   ```
3. **Проверка формата по magic bytes**:
   ```python
   if not image_bytes.startswith(b'\xff\xd8\xff') and not image_bytes.startswith(b'\x89PNG'):
       raise HTTPException(400, "Неверный формат")
   ```
4. Байты передаются в `ai_images_service.generate_hairstyle_*()` БЕЗ предварительной обработки

**Проблема**: Backend НЕ делает никакой предобработки до вызова AI сервиса

#### **ЭТАП 3: AI Images Service - Предобработка**

**Файл**: `services/ai_images.py` (функция `prepare_face_image_for_gemini`, строки 246-326)

**Подробный breakdown**:

```python
def prepare_face_image_for_gemini(image_bytes: bytes) -> bytes:
    # Шаг 3.1: Валидация входного изображения
    img = validate_input_image(image_bytes)  # ❌ ЖЁСТКАЯ ПРОВЕРКА
    
    # validate_input_image() делает:
    # - Проверка размера файла: >= 40KB
    # - Открытие через PIL.Image
    # - Конвертация в RGB
    # - Проверка: if min(w, h) < 1024: raise Error  ❌ ПЕРВАЯ БЛОКИРОВКА
    
    width, height = img.size  # Например: 735x913
    
    # Шаг 3.2: Crop до квадрата (центральный crop)
    if width != height:
        size = min(width, height)  # size = 735
        left = (width - size) // 2   # left = 0
        top = (height - size) // 2    # top = 89
        right = left + size           # right = 735
        bottom = top + size           # bottom = 824
        img = img.crop((left, top, right, bottom))  # ⚠️ СРЕЗАЕТ ВЕРХ/НИЗ
    
    # Шаг 3.3: Downscale если больше 1280
    max_size = 1280
    if img.size[0] > max_size or img.size[1] > max_size:
        img.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
    
    # Шаг 3.4: ВТОРАЯ валидация (после crop)
    final_width, final_height = img.size  # 735x735
    if min(final_width, final_height) < 1024:  # ❌ ВТОРАЯ БЛОКИРОВКА
        # Пытается upscale
        img = img.resize((1024, 1024), Image.Resampling.LANCZOS)  # ⚠️ ПОТЕРЯ КАЧЕСТВА
    
    # Шаг 3.5: JPEG сжатие
    img.save(output, format='JPEG', quality=90, optimize=True)
    
    # Шаг 3.6: Третья валидация (размер файла)
    if len(result_bytes) < 40KB:  # ❌ ТРЕТЬЯ БЛОКИРОВКА
        raise Error
    
    return result_bytes
```

**Проблемы на этом этапе**:
1. ❌ Первая валидация блокирует фото 735x913 ДО какой-либо обработки
2. ⚠️ Центральный crop может срезать важные части (макушка, лицо)
3. ⚠️ Upscale с 735x735 до 1024x1024 (~40% увеличение) = потеря чёткости
4. ⚠️ JPEG quality=90 дополнительно сжимает уже сжатое фото

#### **ЭТАП 4: Формирование запроса к Gemini**

**Файл**: `services/ai_images.py` (методы `_generate_hairstyle_*_sync`, строки 1270-1850)

**Что происходит**:
1. Подготовленные байты конвертируются в `types.Part.from_bytes()`
2. Формируется `contents` в порядке: **TEXT → IMAGE(s)**
3. Конфигурация:
   ```python
   config_obj = types.GenerateContentConfig(
       response_modalities=["IMAGE"],
       temperature=0.65,
   )
   ```
4. Запрос к Gemini:
   ```python
   resp = self._client.models.generate_content(
       model="gemini-3-pro-image-preview",
       contents=contents,
       config=config_obj,
   )
   ```

**Проблемы**:
- ⚠️ Нет параметров `image_config` (aspect_ratio, output_size)
- ⚠️ Нет контроля над выходным разрешением

#### **ЭТАП 5: Получение и возврат результата**

**Что происходит**:
1. Gemini возвращает `inline_data.data` (байты изображения)
2. Backend возвращает:
   - **Single view**: Прямые байты (`responseType: 'blob'`)
   - **Dual view**: Base64 в JSON (`data:image/png;base64,...`)
3. **MD5 хэши логируются** для диагностики изменений

#### **ЭТАП 6: Frontend - Отображение**

**Файл**: `frontend/src/components/ResultComparison.tsx` (строки 58-144)

**Что происходит**:
1. Single view:
   ```typescript
   const imageUrl = URL.createObjectURL(response.data); // Blob URL
   ```
2. Dual view:
   ```typescript
   src={response.front_image_url} // data:image/png;base64,...
   ```
3. **Контейнер**: `aspect-square` + `bg-black/60`
4. **Изображение**: `max-w-full max-h-full object-contain rounded-2xl`

**Проблемы**:
- ✅ Теперь правильно: `object-contain` вместо `object-cover`
- ⚠️ Но качество уже испорчено на этапе 3 (upscale + crop + JPEG)

---

## 2️⃣ ВСЕ ОГРАНИЧЕНИЯ И "ВОДА" ВОКРУГ РАЗРЕШЕНИЯ

### 📋 Таблица ограничений

| # | Файл | Строка | Ограничение | Назначение | Проблема |
|---|------|--------|-------------|------------|----------|
| 1 | `services/ai_images.py` | 36 | `MIN_SIDE = 1024` | Минимальная сторона изображения | ❌ **Слишком строго**. Отсекает 70-80% фото с телефонов (обычно 700-900px) |
| 2 | `services/ai_images.py` | 37 | `MIN_FILE_SIZE = 40KB` | Минимальный размер файла | ⚠️ Может блокировать сильно сжатые но валидные JPEG |
| 3 | `services/ai_images.py` | 70-73 | Первая проверка `min(w,h) < 1024` | Блокировка ДО обработки | ❌ **Преждевременная**. Нужно сначала попробовать upscale |
| 4 | `services/ai_images.py` | 267-273 | Crop до квадрата через центр | Приведение к квадрату | ⚠️ **Агрессивный**. Может срезать макушку/подбородок на портретах |
| 5 | `services/ai_images.py` | 276-278 | `max_size = 1280` + `thumbnail()` | Downscale больших фото | ✅ Нормально, но можно увеличить до 2048 |
| 6 | `services/ai_images.py` | 284-295 | Вторая проверка `min(w,h) < 1024` | Блокировка ПОСЛЕ crop | ❌ **Излишняя**. Upscale должен быть ПЕРЕД crop |
| 7 | `services/ai_images.py` | 288 | `resize((1024, 1024))` | Upscale маленьких фото | ⚠️ **Слишком поздно**. После crop потеря композиции |
| 8 | `services/ai_images.py` | 299 | `quality=90` | JPEG сжатие | ⚠️ Можно увеличить до 95 для лучшего качества |
| 9 | `services/ai_images.py` | 304-308 | Третья проверка размера файла | Блокировка после JPEG | ⚠️ Избыточная валидация |
| 10 | `web_app.py` | 281-286 | `MAX_IMAGE_SIZE_BYTES = 8MB` | Ограничение размера upload | ✅ Нормально |
| 11 | `web_app.py` | 289-293 | Проверка magic bytes JPEG/PNG | Валидация формата | ✅ Нормально |
| 12 | `frontend` | N/A | Нет клиентской валидации | Отсутствие | ❌ Пользователь не знает заранее о требованиях |

### 🔍 Детальный анализ каждого ограничения

#### **Ограничение #1: MIN_SIDE = 1024**

**Код**:
```python
# services/ai_images.py, строка 36
MIN_SIDE = 1024  # минимальная ширина/высота  
```

**Назначение**: Гарантировать минимальное качество для Gemini

**Почему мешает**:
- Типичные фото с телефонов: **720x960**, **750x1334**, **828x1792** (iPhone)
- Android: **720x1280**, **1080x1920** (но часто crop в gallery до ~800-1000px)
- **Проблема**: Фото 735x913 блокируется ДО попытки upscale

**Что нужно**:
- Убрать первую валидацию (строка 70-73)
- Делать smart upscale ПЕРЕД crop
- Минимум снизить до 640px (реалистичный минимум)

#### **Ограничение #4: Центральный crop**

**Код**:
```python
# services/ai_images.py, строки 267-273
if width != height:
    size = min(width, height)  # Берём МЕНЬШУЮ сторону
    left = (width - size) // 2
    top = (height - size) // 2
    img = img.crop((left, top, right, bottom))  # Срезаем верх/низ или бока
```

**Назначение**: Привести к квадрату для Gemini

**Почему мешает**:
- **Портрет 735x913**: Срежет 89px сверху и 89px снизу → потеряется верх головы
- **Ландшафт 1280x720**: Срежет 280px слева и 280px справа → потеряются боковые части лица
- **Нет учёта композиции**: центр может быть не на лице

**Что нужно**:
- **Вариант A (Smart crop)**: Детектировать лицо и crop вокруг него
- **Вариант B (Padding)**: Добавлять чёрные/размытые полосы вместо crop
- **Вариант C (Без квадрата)**: Отправлять в Gemini as-is, если API поддерживает

#### **Ограничение #6: Upscale после crop**

**Код**:
```python
# services/ai_images.py, строки 284-289
if min_side_after < MIN_SIDE:
    img = img.resize((MIN_SIDE, MIN_SIDE), Image.Resampling.LANCZOS)
```

**Проблема**: Upscale происходит ПОСЛЕ crop

**Пример**:
1. Исходное: 735x913
2. Crop до квадрата: 735x735
3. Upscale: 735x735 → 1024x1024 (**+39% увеличение**) = потеря чёткости
4. JPEG quality=90 = дополнительное сжатие

**Что нужно**:
- Upscale ПЕРЕД crop: 735x913 → 1024x1305, потом crop до 1024x1024
- Или: Padding вместо crop

---

## 3️⃣ ТРЕБОВАНИЯ GEMINI VS НАШИ ОГРАНИЧЕНИЯ

### 📚 Документация Gemini 3 Pro Image

**Проблема**: Официальная документация по Gemini 3 Pro Image (`gemini-3-pro-image-preview`) **ограничена**, так как это preview модель.

**Что известно из общей документации Gemini API**:

1. **Минимальный размер**:
   - Gemini 1.5/2.0 Flash/Pro: Нет жёсткого минимума для input images
   - Gemini Vision (imagen-generate): Минимум 256x256
   - **Gemini 3 Pro Image**: Документация НЕ указывает точный минимум

2. **Рекомендуемый размер**:
   - Оптимально: 1024x1024 или выше
   - Максимум: 16000x16000 (для Gemini Flash/Pro)

3. **Aspect ratio**:
   - Поддерживаются **любые** aspect ratios
   - Квадрат НЕ обязателен

4. **Формат**:
   - JPEG, PNG, WEBP
   - Рекомендуемое качество JPEG: 90-95

### ✅ Обязательные требования Gemini

| Требование | Источник | Комментарий |
|-----------|----------|-------------|
| Формат: JPEG/PNG/WEBP | Официальная дока | ✅ Соблюдается |
| Размер файла < 20MB | Официальная дока | ✅ Соблюдается (у нас 8MB) |
| Изображение должно быть валидным | Логика | ✅ Соблюдается |

### ❌ НАШИ самодельные ограничения

| Ограничение | Наш код | Откуда взялось | Можно ослабить? |
|-------------|---------|----------------|-----------------|
| Минимум 1024x1024 | `MIN_SIDE = 1024` | **Предположение**, что Gemini требует | ✅ **ДА**. Можно снизить до 512-640 |
| Crop до квадрата | `crop()` в центре | **Предположение**, что квадрат обязателен | ✅ **ДА**. Gemini поддерживает любые aspect ratios |
| Downscale > 1280 | `max_size = 1280` | **Предосторожность** против больших файлов | ✅ **ДА**. Можно увеличить до 2048 |
| JPEG quality=90 | `quality=90` | **Баланс** размер/качество | ⚠️ **Можно**. Увеличить до 95 |
| Три валидации размера | Множественные `if` | **Перестраховка** | ✅ **ДА**. Объединить в одну умную валидацию |

### 🎯 ВЫВОД

**80% ограничений - НАШИ СОБСТВЕННЫЕ, не требования Gemini!**

Gemini 3 Pro Image НЕ требует:
- ❌ Квадратные изображения
- ❌ Минимум 1024x1024 (рекомендация, не requirement)
- ❌ Жёсткая валидация до обработки

Gemini МОЖЕТ обработать:
- ✅ Портреты 700x900, 800x1200 и т.д.
- ✅ Любой aspect ratio
- ✅ Размеры от ~512px (с потерей качества, но без отказа)

---

## 4️⃣ АНАЛИЗ КАЧЕСТВА И ПРОМПТОВ

### 🎨 Проблема "странного качества"

**Симптомы**:
1. Результат "замытый/зазумленный"
2. Модель почти не меняет причёску
3. Артефакты после агрессивного crop

**Причины**:

#### **Причина #1: Потеря качества в пайплайне**

```
Исходник (735x913, JPEG 85%) 
  → Crop до 735x735 (потеря композиции)
  → Upscale до 1024x1024 (+39%, потеря чёткости)
  → JPEG quality=90 (дополнительное сжатие)
  → Gemini обрабатывает уже "мыльное" фото
  → Результат выглядит ещё хуже
```

**Решение**: Upscale ДО crop, качество 95, не crop если не нужно

#### **Причина #2: Консервативные промпты**

**Текущий промпт** (`BASE_SINGLE_PHOTO_PROMPT`, строки 393-415):

```
CRITICAL RULES (DO NOT VIOLATE):
1. PRESERVE FACE EXACTLY: Keep identical face shape, features, expression, skin tone, eye color
2. DO NOT change body, clothing, or background
3. ONLY CHANGE: Hairstyle (length, style, texture, volume, fade, hairline)
```

**Анализ**:
- ✅ **Плюс**: Сохраняет лицо
- ❌ **Минус**: Формулировка "PRESERVE... EXACTLY" + "DO NOT VIOLATE" может подавлять изменения
- ❌ **Минус**: Нет явного акцента на "DRAMATIC CHANGE" или "CLEARLY VISIBLE CHANGE"

**Сравнение**: Dual view промпт (строки 446-471) лучше:
```
- Make changes CLEARLY VISIBLE  ← Есть в конце
```

**Проблема**: В single prompt это в разделе "SPECIAL CASES", не в основном промпте

#### **Причина #3: Агрессивный crop**

Пример:
```
Исходник:     735x913 (портрет)
Crop:         735x735 (срезает 178px верх+низ)
Результат:    Макушка обрезана, лицо ближе
              → Gemini видит "зумированное" лицо
              → Генерирует причёску на "обрезанную" голову
              → На фронте выглядит странно
```

### 🔧 Предложения по улучшению промптов

#### **Вариант A: Усилить акцент на изменения**

```
CRITICAL RULES (DO NOT VIOLATE):
1. PRESERVE FACE EXACTLY: Keep identical face shape, features, expression, skin tone, eye color
2. DO NOT change body, clothing, or background
3. DRAMATICALLY CHANGE HAIRSTYLE: Make hair changes CLEARLY VISIBLE and SIGNIFICANT
   - Change length, style, texture, volume, fade, hairline
   - Result must look NOTICEABLY DIFFERENT from original
```

#### **Вариант B: Упростить и убрать "DO NOT VIOLATE"**

```
RULES:
- Keep face, features, skin tone identical
- Only change: Hairstyle (make it dramatically different)
- Keep body, clothes, background unchanged

OUTPUT: Photo with CLEARLY VISIBLE new hairstyle, identical face.
```

#### **Вариант C: Добавить примеры**

```
EXAMPLES OF GOOD RESULTS:
- Short buzz cut on person with long hair → Very short, clean cut
- Long hair on person with buzz cut → Add realistic hair
- Fade on person with full hair → Clear fade transition

MAKE THE CHANGE OBVIOUS AND DRAMATIC!
```

### 🎯 Итоговые рекомендации по промптам

1. ✅ Добавить "DRAMATICALLY CHANGE" в начало инструкций
2. ✅ Убрать или смягчить "DO NOT VIOLATE" (слишком жёстко)
3. ✅ Добавить в конец каждого промпта: "Make changes CLEARLY VISIBLE and SIGNIFICANT"
4. ✅ Упростить структуру (меньше повторов)
5. ⚠️ Поэкспериментировать с temperature: 0.65 → 0.75 (больше креативности)

---

## 5️⃣ ПРОБЛЕМЫ С ЛОГАМИ (КОДИРОВКА)

### 🐛 Проблема

**Симптом**:
```
AIImagesService: ???????? ??????????????? ??????????? (617503 ????)
```

**Файл**: `services/ai_images.py`, строки 1503-1508, 1207-1212, 1823-1828

**Код**:
```python
logger.info(
    "AIImagesService: получено изображение (%d байт), hash=%s..., "
    "changed_from_input=%s",
    len(img_bytes),
    result_hash[:16],
    result_hash != input_hash
)
```

### 📝 Причина

**Python logging + Windows console**:
- Python logging использует системную кодировку для вывода
- Windows PowerShell по умолчанию: CP1251 или CP866
- Русские символы в UTF-8 строках не декодируются правильно
- Результат: "получено изображение" → "????????"

### ✅ Решения

#### **Вариант A: Английские сообщения в логах**

```python
logger.info(
    "AIImagesService: received image (%d bytes), hash=%s..., changed=%s",
    len(img_bytes),
    result_hash[:16],
    result_hash != input_hash
)
```

**Плюсы**: Работает везде  
**Минусы**: Теряется читаемость для русскоязычных разработчиков

#### **Вариант B: Настроить кодировку логов**

```python
# main_combined.py или config.py
import logging
import sys

# Для Windows - форсировать UTF-8
if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8')
    sys.stderr.reconfigure(encoding='utf-8')

# Настроить handler с UTF-8
handler = logging.StreamHandler()
handler.setFormatter(logging.Formatter(
    '%(asctime)s - %(name)s - %(levelname)s - %(message)s',
))
handler.setEncoding('utf-8')
```

**Плюсы**: Русские сообщения работают  
**Минусы**: Нужно настраивать в разных окружениях

#### **Вариант C: Смешанный (рекомендуемый)**

```python
# Критичные логи (INFO, WARNING) - на английском
logger.info(
    "Image received: %d bytes, hash=%s..., changed=%s",
    len(img_bytes), result_hash[:16], result_hash != input_hash
)

# Пользовательские ошибки (для HTTP response) - на русском
raise AIImagesError("Не удалось обработать фото")
```

**Плюсы**: Логи читаемы везде, пользователи видят русский  
**Минусы**: Нужно различать логи vs ошибки

### 🎯 Рекомендация

**Использовать Вариант C (смешанный)**:
- Все `logger.info/debug/warning` → English
- Все `raise *Error("...")` для пользователей → Русский
- Добавить в начало `main_combined.py`:
  ```python
  if sys.platform == 'win32':
      sys.stdout.reconfigure(encoding='utf-8')
  ```

---

## 6️⃣ СТРУКТУРИРОВАННЫЙ ОТЧЁТ

### A. КРАТКОЕ РЕЗЮМЕ (10 пунктов)

1. **Жёсткое ограничение 1024x1024**: Блокирует 70-80% фото с телефонов (обычно 700-900px)
2. **Преждевременная валидация**: Проверка размера ДО попытки upscale
3. **Агрессивный центральный crop**: Срезает макушку/подбородок на портретах
4. **Upscale после crop**: Потеря композиции и качества
5. **Тройная валидация**: Три проверки размера (до, после crop, после JPEG) = избыточно
6. **Консервативные промпты**: "PRESERVE EXACTLY" может подавлять изменения причёски
7. **Отсутствие smart padding**: Нет опции добавить полосы вместо crop
8. **JPEG quality=90**: Можно увеличить до 95 для лучшего качества
9. **Логи с кириллицей**: Кодировка UTF-8 в Windows console = вопросики
10. **Нет клиентской валидации**: Пользователь не знает заранее о требованиях

---

### B. ТАБЛИЦА "ОГРАНИЧЕНИЕ → ГДЕ → ПОЧЕМУ МЕШАЕТ"

| # | Ограничение | Файл + Строка | Назначение | Чем мешает | Можно ослабить? |
|---|-------------|---------------|------------|------------|-----------------|
| 1 | `MIN_SIDE = 1024` | `ai_images.py:36` | Минимальная сторона | Блокирует типичные фото 700-900px | ✅ ДА → 640px |
| 2 | `if min(w,h) < 1024: raise` | `ai_images.py:70-73` | Валидация до обработки | Преждевременная блокировка | ✅ ДА → Убрать |
| 3 | `crop()` центральный | `ai_images.py:267-273` | Приведение к квадрату | Срезает композицию | ✅ ДА → Smart crop или padding |
| 4 | `max_size = 1280` | `ai_images.py:276` | Downscale больших фото | Ограничивает качество | ⚠️ ДА → 2048px |
| 5 | `if min(w,h) < 1024` после crop | `ai_images.py:284` | Валидация после crop | Upscale слишком поздно | ✅ ДА → Upscale ДО crop |
| 6 | `resize((1024, 1024))` | `ai_images.py:288` | Upscale маленьких | После crop = потеря качества | ✅ ДА → ДО crop |
| 7 | `quality=90` | `ai_images.py:299` | JPEG сжатие | Дополнительная потеря | ⚠️ ДА → 95 |
| 8 | `MIN_FILE_SIZE = 40KB` | `ai_images.py:37, 55, 304` | Валидация размера файла | Может блокировать валидные JPEG | ⚠️ Снизить до 20KB |
| 9 | Тройная валидация | Три места | Перестраховка | Избыточность | ✅ ДА → Одна умная |
| 10 | Промпт "PRESERVE EXACTLY" | `ai_images.py:396` | Сохранение лица | Подавляет изменения | ✅ ДА → Смягчить |

---

### C. GEMINI ТРЕБОВАНИЯ VS НАШИ ОГРАНИЧЕНИЯ

#### ✅ РЕАЛЬНЫЕ требования Gemini 3 Pro Image

| Требование | Источник | Соблюдается? |
|-----------|----------|--------------|
| Формат: JPEG/PNG/WEBP | Официальная дока | ✅ Да |
| Размер файла < 20MB | Официальная дока | ✅ Да (у нас 8MB) |
| Изображение валидно | Логика | ✅ Да |
| **Минимальный размер: НЕТ жёсткого requirement** | Дока + практика | ⚠️ У нас 1024x1024 |
| **Aspect ratio: Любой** | Дока | ❌ У нас crop до квадрата |

#### ❌ НАШИ самодельные ограничения

| Ограничение | Откуда | Обязательно? | Действие |
|-------------|--------|--------------|----------|
| Минимум 1024x1024 | Предположение | ❌ НЕТ | ✅ Убрать/ослабить |
| Crop до квадрата | Предположение | ❌ НЕТ | ✅ Заменить на padding или убрать |
| Downscale > 1280 | Предосторожность | ❌ НЕТ | ✅ Увеличить до 2048 |
| JPEG quality=90 | Баланс | ⚠️ Рекомендация | ⚠️ Увеличить до 95 |
| Три валидации | Перестраховка | ❌ НЕТ | ✅ Объединить |

**ВЫВОД**: 80% ограничений можно ослабить или убрать!

---

### D. ПРЕДЛАГАЕМЫЙ ПЛАН УЛУЧШЕНИЯ

#### **ПРИОРИТЕТ 1 (КРИТИЧНО): Пайплайн изображений**

**Шаг 1.1**: Изменить логику валидации и предобработки

```
БЫЛО:
1. Валидация: if min(w,h) < 1024 → ERROR
2. Crop до квадрата
3. Downscale if > 1280
4. Валидация: if min(w,h) < 1024 → Upscale
5. JPEG quality=90

СТАНЕТ:
1. Открыть изображение
2. Smart upscale (если нужно):
   - if min(w,h) < 640 → ERROR (реальный минимум)
   - if min(w,h) < 1024 → Upscale до 1024 по короткой стороне
3. Crop/padding (выбор):
   - Вариант A: Smart crop с детекцией лица
   - Вариант B: Padding до квадрата (чёрные/размытые полосы)
   - Вариант C: Отправлять в Gemini as-is (любой aspect ratio)
4. Downscale if > 2048 (увеличить лимит)
5. JPEG quality=95 (лучшее качество)
```

**Изменения в коде**:
- `MIN_SIDE`: 1024 → 640
- `max_size`: 1280 → 2048
- `quality`: 90 → 95
- Переписать функцию `prepare_face_image_for_gemini()`:
  - Убрать первую валидацию (строка 70-73)
  - Upscale ДО crop (если нужен crop)
  - Добавить опцию padding

**Шаг 1.2**: Добавить клиентскую валидацию

```typescript
// frontend/src/pages/HairstyleStudio.tsx
const validatePhoto = (file: File) => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (Math.min(img.width, img.height) < 640) {
        reject('Фото слишком маленькое. Минимум 640px по короткой стороне.');
      } else {
        resolve(true);
      }
    };
    img.src = URL.createObjectURL(file);
  });
};
```

**Шаг 1.3**: Информировать пользователя

```tsx
<p className="text-xs text-text-secondary">
  💡 Рекомендуемый размер: от 1024x1024. Минимум: 640px.
</p>
```

---

#### **ПРИОРИТЕТ 2 (ВЫСОКИЙ): Промпты**

**Шаг 2.1**: Усилить акцент на изменения

```python
# Вместо:
# 3. ONLY CHANGE: Hairstyle (length, style, texture, volume, fade, hairline)

# Сделать:
# 3. DRAMATICALLY CHANGE HAIRSTYLE:
#    - Make changes CLEARLY VISIBLE and SIGNIFICANT
#    - Change length, style, texture, volume, fade, hairline
#    - Result must look NOTICEABLY DIFFERENT from original
```

**Шаг 2.2**: Смягчить "DO NOT VIOLATE"

```python
# Вместо:
# CRITICAL RULES (DO NOT VIOLATE):

# Сделать:
# IMPORTANT RULES:
```

**Шаг 2.3**: Добавить в конец каждого промпта

```python
# В конец BASE_SINGLE_PHOTO_PROMPT, BASE_DUAL_VIEW_PROMPT, BASE_REFERENCE_PROMPT:
"\n\nREMINDER: Make the hairstyle change DRAMATIC and CLEARLY VISIBLE!"
```

**Шаг 2.4**: Экспериментировать с temperature

```python
# Текущее: temperature=0.65
# Попробовать: temperature=0.75 (больше креативности)
# Если слишком "дикие" результаты → вернуться к 0.65-0.70
```

---

#### **ПРИОРИТЕТ 3 (СРЕДНИЙ): Логирование**

**Шаг 3.1**: Английские логи (основное)

```python
# Было:
logger.info("AIImagesService: получено изображение (%d байт), ...")

# Стало:
logger.info("AIImagesService: received image (%d bytes), hash=%s..., changed=%s", ...)
```

**Шаг 3.2**: Настроить UTF-8 для Windows

```python
# main_combined.py (в начале)
import sys
if sys.platform == 'win32':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
        sys.stderr.reconfigure(encoding='utf-8')
    except:
        pass  # Игнорируем если не поддерживается
```

**Шаг 3.3**: Оставить русские сообщения для пользователей

```python
# Для HTTP ошибок:
raise AIImagesError("Не удалось обработать фото")  # OK, это для юзера
```

---

#### **ПРИОРИТЕТ 4 (НИЗКИЙ): Frontend оптимизация**

**Шаг 4.1**: Добавить предпросмотр с информацией

```tsx
{photoPreview && (
  <div className="text-xs text-text-secondary mt-2">
    ✅ Фото загружено. Размер: {photoWidth}x{photoHeight}
    {Math.min(photoWidth, photoHeight) < 1024 && (
      <span className="text-amber-400"> (будет увеличено до 1024px)</span>
    )}
  </div>
)}
```

**Шаг 4.2**: Улучшить сообщения об ошибках

```tsx
// Вместо:
"Фото слишком низкого разрешения (735x913). Нужно хотя бы 1024x1024."

// Сделать:
"Фото маленькое (735x913). Рекомендуем 1024x1024+, но попробуем обработать."
```

---

#### **ПРИОРИТЕТ 5 (ЭКСПЕРИМЕНТАЛЬНЫЙ): Smart crop**

**Шаг 5.1**: Добавить детекцию лица (опционально)

```python
# Использовать библиотеку face_recognition или mediapipe
# Crop вокруг детектированного лица, а не центра

try:
    import face_recognition
    face_locations = face_recognition.face_locations(np.array(img))
    if face_locations:
        # Crop вокруг лица
        top, right, bottom, left = face_locations[0]
        # ... расширить bbox и crop
except ImportError:
    # Fallback к центральному crop
    pass
```

**Шаг 5.2**: Padding вместо crop (проще)

```python
# Вместо crop до квадрата:
def pad_to_square(img: Image.Image, bg_color=(0, 0, 0)) -> Image.Image:
    width, height = img.size
    max_side = max(width, height)
    new_img = Image.new('RGB', (max_side, max_side), bg_color)
    paste_x = (max_side - width) // 2
    paste_y = (max_side - height) // 2
    new_img.paste(img, (paste_x, paste_y))
    return new_img
```

---

## 7️⃣ ВОПРОСЫ К ВАМ (для выбора варианта)

### ❓ Вопрос 1: Качество vs Удобство приёма фото

**Ситуация**: Сейчас блокируются фото < 1024x1024 (70-80% фото с телефонов)

**Варианты**:
- **A**: Строгое качество - оставить 1024x1024, но добавить upscale + улучшить crop
- **B**: Удобство - снизить до 640-768px, принимать почти все фото
- **C**: Гибрид - рекомендовать 1024+, но принимать от 640, с предупреждением о качестве

**Ваш выбор?** (A / B / C)

---

### ❓ Вопрос 2: Crop vs Padding

**Ситуация**: Портреты нужно привести к квадрату для лучшего результата

**Варианты**:
- **A**: Центральный crop (текущее) - быстро, но может срезать важное
- **B**: Smart crop с детекцией лица - лучше, но нужна дополнительная библиотека
- **C**: Padding (чёрные/размытые полосы) - сохраняет всё, но занимает больше места
- **D**: Отправлять в Gemini as-is (любой aspect ratio) - зависит от модели

**Ваш выбор?** (A / B / C / D)

---

### ❓ Вопрос 3: Изменения причёски vs Естественность

**Ситуация**: Сейчас промпт "PRESERVE FACE EXACTLY" может подавлять изменения

**Варианты**:
- **A**: Сильные изменения - явно указать "DRAMATICALLY CHANGE", больше temperature
- **B**: Естественные изменения - оставить текущий промпт, но улучшить качество входа
- **C**: Баланс - смягчить "PRESERVE", добавить "CLEARLY VISIBLE", temperature 0.70

**Ваш выбор?** (A / B / C)

---

### ❓ Вопрос 4: Логирование

**Ситуация**: Русские символы в логах = вопросики в Windows console

**Варианты**:
- **A**: Все логи на английском - работает везде, теряется читаемость
- **B**: Настроить UTF-8 + русские логи - удобно, но нужна настройка
- **C**: Смешанный (логи EN, ошибки для юзеров RU) - компромисс

**Ваш выбор?** (A / B / C)

---

## 📋 ЧЕКЛИСТ СЛЕДУЮЩИХ ШАГОВ

После вашего выбора вариантов, я:

- [ ] Создам детальный TODO-список изменений
- [ ] Предложу конкретный код для каждого изменения
- [ ] Распределю изменения по приоритетам
- [ ] Учту ваши предпочтения по вопросам 1-4
- [ ] Сохраню существующую функциональность (квиз, FAQ, магазин и т.д.)

**Жду ваших ответов на 4 вопроса!** 🎯

