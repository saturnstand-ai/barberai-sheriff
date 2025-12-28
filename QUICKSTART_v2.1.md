# ⚡ BarberAI v2.1 - Quick Start

## 🚀 Запуск за 3 Минуты

### 1️⃣ Backend (FastAPI)

```bash
# В корне проекта
uvicorn web_app:app --reload --host 0.0.0.0 --port 8000
```

✅ Backend запущен на http://localhost:8000

### 2️⃣ Frontend (React + Vite)

```bash
cd frontend
npm install  # первый раз
npm run dev
```

✅ Frontend запущен на http://localhost:3000

### 3️⃣ Откройте в браузере

```
http://localhost:3000
```

---

## 🎯 Что Попробовать

### 1. Bottom Navigation
- Переключайтесь между табами внизу
- Смотрите анимации иконок
- Наслаждайтесь плавными переходами

### 2. AI-Примерка "Свой Вариант"
- Таб 💇 Причёски
- Нажмите **"✏️ Свой вариант"**
- Введите:
  ```
  Сбоку 3 мм, сверху 5 см, 
  лёгкий mid fade, без выбритых линий
  ```
- Загрузите фото → Примерить

### 3. Флоу Записи (NEW!)
- Таб 📝 Запись
- Пройдите 5 шагов:
  1. Выберите мастера
  2. Выберите услугу
  3. Выберите дату/время
  4. Заполните контакты
  5. ✨ **Включите "AI-предпросмотр"**

### 4. AI-Предпросмотр с Референсом (NEW!)
- На шаге 5 записи:
  - Загрузите **ваше селфи**
  - Загрузите **фото-референс** с причёской
  - Нажмите "Сгенерировать"
  - Увидите: как причёска будет на вас!

### 5. Empty States (NEW!)
- **Магазин:** откройте пустую корзину
- **Кешбэк:** посмотрите empty state

---

## 📚 Документация

| Файл | Описание |
|------|----------|
| `RELEASE_NOTES_v2.1.md` | Release notes |
| `UPGRADE_v2.1_SUMMARY.md` | Полное описание изменений |
| `UPGRADE_DEMO_GUIDE.md` | Гайд для демонстрации |
| `QUICKSTART_v2.1.md` | Этот файл |

---

## 🔑 Ключевые Фичи v2.1

✅ Улучшенный AI-промпт для кастомных описаний  
✅ AI-предпросмотр с референс-фото  
✅ 5-шаговый флоу записи с выбором мастера  
✅ Bottom navigation bar  
✅ Премиальные анимации  
✅ Empty states для корзины и кешбэка  

---

## 🛠 Requirements

### Backend
- Python 3.10+
- FastAPI
- Google Gemini API key

### Frontend
- Node.js 18+
- npm / yarn

---

## 🎬 Demo Mode

### Показ Empty States

**Кешбэк (пустой):**
По умолчанию показывается empty state.

**Кешбэк (с историей):**
```typescript
// frontend/src/components/CashbackTab.tsx
const MOCK_BALANCE = 1500; // изменить с 0 на 1500
```

---

## 💡 Горячие Клавиши

| Что | Где |
|-----|-----|
| Пресетные стили | Таб 💇 |
| Свой вариант | Таб 💇 → ✏️ кнопка |
| AI-предпросмотр | Таб 📝 → шаг 5 |
| Корзина | Таб 🛍 → кнопка справа |
| Empty states | Корзина пустая / кешбэк = 0 |

---

## 🐛 Troubleshooting

### Backend не запускается
```bash
pip install -r requirements.txt
```

### Frontend ошибки
```bash
cd frontend
rm -rf node_modules
npm install
```

### AI не генерирует
Проверьте `.env`:
```
GOOGLE_API_KEY=your_key_here
```

### Долгая генерация
Это нормально! Gemini требует 20-30 секунд.

---

## 📦 Структура Проекта

```
ai-barber-bot2/
├── web_app.py              # FastAPI backend
├── services/
│   └── ai_images.py        # AI logic (NEW method!)
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   │   └── MainAppPage.tsx    # Bottom navbar (NEW!)
│   │   ├── components/
│   │   │   ├── BookingTab.tsx     # New flow (NEW!)
│   │   │   ├── MasterCard.tsx     # NEW!
│   │   │   ├── BookingPreview.tsx # NEW!
│   │   │   ├── ShopTab.tsx        # Animations + empty
│   │   │   └── CashbackTab.tsx    # Animations + empty
│   │   ├── types/index.ts         # New types (NEW!)
│   │   └── api/client.ts          # New method (NEW!)
├── RELEASE_NOTES_v2.1.md
├── UPGRADE_v2.1_SUMMARY.md
├── UPGRADE_DEMO_GUIDE.md
└── QUICKSTART_v2.1.md      # <-- Вы здесь
```

---

## 🎯 Next Steps

1. ✅ Попробуйте AI-предпросмотр с референсом
2. ✅ Пройдите флоу записи полностью
3. ✅ Посмотрите анимации bottom navbar
4. ✅ Проверьте empty states
5. 📖 Прочитайте `UPGRADE_DEMO_GUIDE.md` для деталей

---

**Готово! Теперь у вас премиальный BarberAI Mini App 💈✨**

**Version:** 2.1.0  
**Status:** ✅ Production Ready  
**Date:** November 19, 2025

