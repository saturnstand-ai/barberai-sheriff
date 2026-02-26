# 🔍 DIAGNOSTIC LOGGING - PHOTO UPLOAD

**Date:** 2026-01-07  
**Status:** ✅ READY FOR TESTING  
**Build:** SUCCESS (4.16s)

---

## 🎯 ЦЕЛЬ

Диагностировать, почему фото не загружается.

**НЕ переписывали архитектуру** - только добавили логирование.

---

## 📝 ЧТО ДОБАВЛЕНО

### PhotoUploader.tsx

**1. Click Handler:**
```typescript
onClick={() => {
  console.log('[PhotoUploader] 🖱️ Upload area clicked');
  console.log('[PhotoUploader] 🖱️ fileInputRef.current:', fileInputRef.current);
  fileInputRef.current?.click();
  console.log('[PhotoUploader] 🖱️ After click() call');
}}
```

**2. handleFileChange:**
```typescript
const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
  console.log('[PhotoUploader] 1️⃣ onChange fired');
  console.log('[PhotoUploader] 2️⃣ handleFileChange entry', {
    files: event.target.files,
    filesLength: event.target.files?.length,
    value: event.target.value
  });

  const file = event.target.files?.[0];
  
  console.log('[PhotoUploader] 3️⃣ After getting file', {
    file: file,
    fileName: file?.name,
    fileType: file?.type,
    fileSize: file?.size
  });

  // Android fix: reset input
  event.target.value = '';
  
  // Key-based reset for Android compatibility
  setInputKey(prev => prev + 1);
  
  if (!file) {
    console.log('[PhotoUploader] ❌ No file - returning');
    return;
  }

  console.log('[PhotoUploader] 4️⃣ Before onPhotoSelect call');
  onPhotoSelect(file);
  console.log('[PhotoUploader] 5️⃣ After onPhotoSelect call');
};
```

**3. handleDrop:**
```typescript
const handleDrop = (event: React.DragEvent) => {
  console.log('[PhotoUploader] DROP event fired');
  event.preventDefault();
  event.stopPropagation();
  setDragActive(false);

  const file = event.dataTransfer.files?.[0];
  console.log('[PhotoUploader] DROP file:', file);
  
  if (!file) return;

  onPhotoSelect(file);
};
```

**4. clearPhoto:**
```typescript
const clearPhoto = () => {
  console.log('[PhotoUploader] clearPhoto called');
  if (fileInputRef.current) {
    fileInputRef.current.value = '';
  }
  setInputKey(prev => prev + 1);
  onPhotoSelect(null);
};
```

**5. Key-based Input Reset:**
```typescript
const [inputKey, setInputKey] = useState(0);

<input
  key={inputKey}  // ← Пересоздаёт input при изменении key
  ref={fileInputRef}
  type="file"
  accept="image/jpeg,image/png,image/jpg"
  onChange={handleFileChange}
  className="hidden"
/>
```

---

### HairstyleStudio.tsx

**handlePhotoUpload:**
```typescript
const handlePhotoUpload = useCallback((file: File | null, type: 'single' | 'front' | 'profile') => {
  console.log('[HairstyleStudio] 🎯 handlePhotoUpload called', {
    file: file,
    fileName: file?.name,
    fileType: file?.type,
    fileSize: file?.size,
    type: type
  });

  if (!file) {
    console.log('[HairstyleStudio] ❌ No file - clearing state');
    // ... cleanup
    return;
  }

  // ❗️ТОЛЬКО URL.createObjectURL - никакого FileReader
  console.log('[HairstyleStudio] ✅ Creating preview URL for file:', file.name);
  const previewUrl = URL.createObjectURL(file);
  console.log('[HairstyleStudio] ✅ Preview URL created:', previewUrl);

  // ... set state
}, [photoPreview, frontPhotoPreview, profilePhotoPreview]);
```

---

## 🔍 КАК ДИАГНОСТИРОВАТЬ

### Откройте DevTools Console

**Ожидаемый поток логов (если всё работает):**

```
[PhotoUploader] 🖱️ Upload area clicked
[PhotoUploader] 🖱️ fileInputRef.current: <input>
[PhotoUploader] 🖱️ After click() call
[PhotoUploader] 1️⃣ onChange fired
[PhotoUploader] 2️⃣ handleFileChange entry { files: FileList, filesLength: 1, value: "..." }
[PhotoUploader] 3️⃣ After getting file { file: File, fileName: "...", fileType: "image/jpeg", fileSize: 123456 }
[PhotoUploader] 4️⃣ Before onPhotoSelect call
[PhotoUploader] 5️⃣ After onPhotoSelect call
[HairstyleStudio] 🎯 handlePhotoUpload called { file: File, fileName: "...", type: "single" }
[HairstyleStudio] ✅ Creating preview URL for file: ...
[HairstyleStudio] ✅ Preview URL created: blob:http://...
```

---

## 🚨 ВОЗМОЖНЫЕ ПРОБЛЕМЫ

### 1. onClick не срабатывает
**Лог:**
```
(ничего)
```
**Причина:** UI элемент не кликабельный или перекрыт другим элементом.

---

### 2. onChange не срабатывает
**Лог:**
```
[PhotoUploader] 🖱️ Upload area clicked
[PhotoUploader] 🖱️ fileInputRef.current: <input>
[PhotoUploader] 🖱️ After click() call
(ничего дальше)
```
**Причина:** 
- File picker не открылся
- Пользователь отменил выбор
- Android WebView блокирует file input

---

### 3. FileList = null (Android bug)
**Лог:**
```
[PhotoUploader] 1️⃣ onChange fired
[PhotoUploader] 2️⃣ handleFileChange entry { files: null, filesLength: undefined, value: "" }
[PhotoUploader] 3️⃣ After getting file { file: undefined, fileName: undefined, ... }
[PhotoUploader] ❌ No file - returning
```
**Причина:** Android WebView не передаёт FileList.

**Решение:** Уже добавлен key-based reset:
```typescript
const [inputKey, setInputKey] = useState(0);
setInputKey(prev => prev + 1); // Пересоздаёт input
```

---

### 4. File есть, но onPhotoSelect не вызывается
**Лог:**
```
[PhotoUploader] 3️⃣ After getting file { file: File, ... }
[PhotoUploader] 4️⃣ Before onPhotoSelect call
(ничего дальше)
```
**Причина:** onPhotoSelect undefined или не передан в props.

---

### 5. onPhotoSelect вызывается, но handlePhotoUpload не срабатывает
**Лог:**
```
[PhotoUploader] 5️⃣ After onPhotoSelect call
(ничего дальше)
```
**Причина:** handlePhotoUpload не передан в onPhotoSelect callback.

---

### 6. handlePhotoUpload срабатывает, но preview не создаётся
**Лог:**
```
[HairstyleStudio] 🎯 handlePhotoUpload called { file: File, ... }
[HairstyleStudio] ✅ Creating preview URL for file: ...
(ошибка или ничего)
```
**Причина:** URL.createObjectURL() падает или state не обновляется.

---

## 🔧 ANDROID FIX

### Key-based Input Reset

**Проблема:** Android WebView иногда не обновляет FileList при повторном выборе.

**Решение:**
```typescript
const [inputKey, setInputKey] = useState(0);

// При каждом выборе файла
setInputKey(prev => prev + 1);

// Input пересоздаётся
<input key={inputKey} ... />
```

**Эффект:** Каждый раз создаётся новый DOM элемент, Android не может "закешировать" старое состояние.

---

## 🚀 DEPLOYMENT

```bash
cd c:/Users/MSI/Desktop/ai-barber-bot-sherif/frontend

# Deploy
scp -r dist/* root@sheriff24.ru:/opt/iabarber.sheriff/frontend/dist/

# Reload nginx
ssh root@sheriff24.ru 'nginx -t && systemctl reload nginx'
```

---

## 🧪 ТЕСТИРОВАНИЕ

### На Android (старый Samsung)

1. Откройте DevTools через Chrome Remote Debugging
2. Кликните "Загрузите фото"
3. Выберите фото
4. Смотрите console

**Ожидание:**
- Все логи появляются по порядку
- Preview появляется

**Если нет:**
- Найдите, где поток прерывается
- Сообщите, какой последний лог появился

---

### На iPhone

1. Откройте Safari Web Inspector
2. Кликните "Загрузите фото"
3. Выберите фото
4. Смотрите console

---

### На Desktop

1. Откройте DevTools (F12)
2. Кликните "Загрузите фото"
3. Выберите фото
4. Смотрите console

---

## 📊 CHECKLIST

- [x] Добавлены логи в onClick
- [x] Добавлены логи в onChange
- [x] Добавлены логи в handleFileChange (entry)
- [x] Добавлены логи после получения file
- [x] Добавлены логи перед onPhotoSelect
- [x] Добавлены логи после onPhotoSelect
- [x] Добавлены логи в handlePhotoUpload
- [x] Добавлены логи при создании preview URL
- [x] Добавлен key-based input reset
- [x] Build успешен
- [x] Готово к деплою

---

## 🎯 СЛЕДУЮЩИЙ ШАГ

1. **Задеплоить** на production
2. **Открыть** на Android
3. **Попробовать** загрузить фото
4. **Посмотреть** console logs
5. **Найти**, где поток прерывается
6. **Сообщить** результаты

---

**Статус:** ✅ **READY FOR TESTING**

**Логирование:** ✅ **COMPREHENSIVE**

**Build:** ✅ **SUCCESS (4.16s)**
