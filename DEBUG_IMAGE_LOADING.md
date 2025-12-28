# 🐛 Диагностика: Почему первые 4 фото не загружаются в студии

## Проблема
- **На главной странице**: Все фото загружаются ✅ (включая fade, taper_fade, textured_crop, side_part)
- **В студии**: Первые 4 карточки БЕЗ фото ❌, остальные С ФОТО ✅

## Анализ

### 1. Порядок стилей

**API (data/styles.json)**:
1. fade
2. taper_fade  
3. textured_crop
4. side_part
5. slick_back
6. curtains
7. mullet
8. pompadour
... (20 всего)

**HAIRSTYLE_CONFIGS (frontend/src/config/hairstyles.ts)**:
1. fade
2. textured_crop  ← Порядок отличается!
3. side_part
4. slick_back
5. wolf_cut
6. **taper_fade** ← На 6-й позиции вместо 2-й!
... (20 всего)

### 2. Пути к изображениям

Все пути обновлены правильно:
```typescript
{ id: "fade", previewImage: "/styles/catalog/1-fade.jpg" } ✅
{ id: "taper_fade", previewImage: "/styles/catalog/2-taper-fade.jpg" } ✅
{ id: "textured_crop", previewImage: "/styles/catalog/3-textured-crop.jpg" } ✅
{ id: "side_part", previewImage: "/styles/catalog/4-side-part.jpg" } ✅
```

### 3. Файлы существуют
```
frontend/public/styles/catalog/
  ✅ 1-fade.jpg
  ✅ 2-taper-fade.jpg
  ✅ 3-textured-crop.jpg
  ✅ 4-side-part.jpg
  ... (все 18 файлов на месте)
```

## Возможные причины

### Причина 1: Кеш браузера
Старые пути к изображениям закешированы для первых 4 стилей.

**Решение:**
1. Откройте DevTools (F12)
2. Перейдите на вкладку Network
3. Отметьте "Disable cache"
4. Нажмите Ctrl + Shift + R

### Причина 2: React State не обновился
Компонент StyleCard может использовать старое состояние для первых элементов.

**Проверка:**
- Открыть React DevTools
- Проверить props компонента StyleCard для первых 4 карточек
- Убедиться, что previewImage содержит правильный путь

### Причина 3: Skeleton Loader
Первые 4 элемента показываются как skeleton (loading state) и не обновляются.

**Код в HairstyleStudio.tsx (строка 465-468):**
```typescript
{stylesLoading ? (
  [1, 2, 3, 4].map(i => (
    <div key={i} className="h-48 bg-sheriff-bg-elevated..." />
  ))
```

### Причина 4: ImageError State
У компонента StyleCard есть состояние `imageError`, которое может быть установлено для первых 4 изображений.

## Решение

### Шаг 1: Очистить кеш и перезагрузить
```
1. Откройте http://localhost:3004/ (НОВЫЙ ПОРТ!)
2. Нажмите Ctrl + Shift + R
3. Перейдите в раздел "Студия"
```

### Шаг 2: Проверить Network в DevTools
```
1. F12 → вкладка Network
2. Фильтр: Images
3. Проверить, какие запросы к /styles/catalog/*.jpg возвращают 404
```

### Шаг 3: Проверить Console на ошибки
```
1. F12 → вкладка Console
2. Поискать ошибки загрузки изображений
3. Проверить пути в ошибках
```

### Шаг 4: Открыть тестовую страницу
```
http://localhost:3004/test-image-loading.html

Она покажет, какие из 18 фото загружаются, а какие нет.
```

## Временное решение (если проблема persist)

Можно добавить `key` prop с timestamp для принудительного обновления:

```typescript
<StyleCard
  key={`${s.id}-${Date.now()}`}  // Принудительный rerender
  style={...}
  previewImage={config.previewImage}
/>
```

Или добавить `?v=${Date.now()}` к путям изображений для обхода кеша:

```typescript
previewImage: `/styles/catalog/1-fade.jpg?v=${Date.now()}`
```

## Что изменилось в коде

✅ `HairstyleStudio.tsx` строка 482: `showImage={true}`
✅ `StyleCard.tsx`: улучшены hover-эффекты (scale-110, object-center)
✅ `hairstyles.ts`: все 20 путей обновлены на `/styles/catalog/[N-название].jpg`

---

**Следующий шаг:** 
Откройте `http://localhost:3004/` в браузере, нажмите Ctrl+Shift+R и проверьте раздел "Студия"!

