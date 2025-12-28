# ⚡ BarberAI Web App - Быстрый старт

## 📦 Что было добавлено

К вашему существующему Telegram боту был добавлен **полный веб-интерфейс**:

### ✅ Backend (FastAPI)
- `web_app.py` - FastAPI приложение с HTTP API
- `main_combined.py` - запуск бота + API одновременно
- Эндпоинты:
  - `GET /api/styles` - список стилей
  - `POST /api/hairstyle/try` - примерка причёски
  - `POST /api/hairstyle/try-base64` - результат в base64

### ✅ Frontend (React + TypeScript)
- Полное Mini App приложение в `frontend/`
- Интеграция с Telegram WebApp SDK
- Адаптивный дизайн (TailwindCSS)
- Компоненты: выбор стиля, загрузка фото, результат до/после

## 🚀 Запуск за 3 шага

### Шаг 1: Backend

```bash
# Установите новые зависимости
pip install -r requirements.txt

# Запустите бот + API
python main_combined.py
```

✅ Backend готов на http://localhost:8000  
📖 Docs: http://localhost:8000/docs

### Шаг 2: Frontend

**Новый терминал:**

```bash
cd frontend

# Установите зависимости (первый раз)
npm install

# Запустите dev server
npm run dev
```

✅ Frontend готов на http://localhost:3000

### Шаг 3: Настройте Telegram Mini App

1. Откройте [@BotFather](https://t.me/BotFather)
2. Отправьте команду `/setmenubutton`
3. Выберите своего бота
4. Введите название кнопки: `🎨 Примерить причёску`
5. Введите URL:
   - **Для локальной разработки:** сначала создайте ngrok туннель (см. ниже)
   - **Для продакшена:** ваш деплой URL

### Локальная разработка с ngrok

```bash
# Установите ngrok (один раз)
# Windows: choco install ngrok
# Mac: brew install ngrok
# Linux: snap install ngrok

# Создайте туннель
ngrok http 3000
```

Используйте полученный URL (например, `https://abc123.ngrok.io`) в BotFather.

## 🎯 Тестирование

### В браузере (без Telegram)
Просто откройте: http://localhost:3000

Будет работать с mock данными для UI тестирования.

### В Telegram
1. Настройте ngrok как описано выше
2. Откройте бота в Telegram
3. Нажмите кнопку меню "🎨 Примерить причёску"
4. Выберите стиль, загрузите фото, примерьте!

## 📁 Новые файлы

```
ai-barber-bot2/
├── web_app.py              # ← НОВЫЙ: FastAPI приложение
├── main_combined.py        # ← НОВЫЙ: Комбо запуск
├── requirements.txt        # ← ОБНОВЛЁН: + FastAPI
├── WEBAPP_SETUP.md         # ← НОВЫЙ: Полная документация
├── QUICKSTART_WEBAPP.md    # ← НОВЫЙ: Этот файл
│
└── frontend/               # ← НОВАЯ ДИРЕКТОРИЯ
    ├── src/
    │   ├── components/     # UI компоненты
    │   ├── pages/          # HairstyleStudio
    │   ├── api/            # API клиент
    │   ├── utils/          # Telegram SDK
    │   └── types/          # TypeScript типы
    ├── package.json
    ├── vite.config.ts
    ├── tailwind.config.js
    └── README.md
```

## 🔧 Важные моменты

### ✅ Что сохранено
- **Все существующие хендлеры** бота работают как прежде
- **AIImagesService** переиспользуется и в боте, и в Web API
- **База данных, конфиг, сервисы** - всё общее
- Можно запускать только бот (`python main.py`) или всё вместе

### 🎨 Что добавлено
- HTTP API для веб-клиентов
- React фронтенд с Telegram Mini App интеграцией
- Единый запуск в одном процессе
- Swagger документация API

## 🐛 Проблемы?

### Backend не запускается
```bash
pip install --upgrade pip
pip install -r requirements.txt
```

### Frontend не запускается
```bash
cd frontend
rm -rf node_modules package-lock.json
npm install
```

### API недоступно
Проверьте что backend запущен на порту 8000:
```bash
curl http://localhost:8000/health
```

### Telegram не открывает Mini App
- Убедитесь что URL доступен извне (используйте ngrok)
- URL должен быть HTTPS (ngrok даёт HTTPS)
- Проверьте настройки в @BotFather

## 📚 Полная документация

См. **WEBAPP_SETUP.md** для:
- Детальной архитектуры
- Инструкций по деплою
- API документации
- Troubleshooting

## 💡 Следующие шаги

1. **Протестируйте локально** (браузер + Telegram)
2. **Кастомизируйте дизайн** (frontend/tailwind.config.js)
3. **Добавьте свои стили** (data/styles.json)
4. **Задеплойте**:
   - Backend на VPS/Railway/Render
   - Frontend на Vercel/Netlify
5. **Настройте домен** и обновите URL в @BotFather

---

**Готово! 🎉**

Теперь у вас полноценный Telegram Mini App поверх существующего бота!

