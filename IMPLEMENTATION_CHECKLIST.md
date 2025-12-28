# ✅ Checklist внедрения Web App

Используйте этот checklist для внедрения и запуска BarberAI Web App.

## 📦 Backend Setup

### ✅ Шаг 1: Обновите зависимости

```bash
pip install -r requirements.txt
```

**Проверка:**
- [ ] Установлен `fastapi`
- [ ] Установлен `uvicorn`
- [ ] Установлен `python-multipart`
- [ ] Установлен `google-genai`

### ✅ Шаг 2: Проверьте конфигурацию

Файл `.env` должен содержать:
- [ ] `TELEGRAM_TOKEN` - токен бота
- [ ] `GOOGLE_API_KEY` - API ключ Google AI
- [ ] `IMAGES_MODEL=gemini-2.0-flash-exp` (или актуальная модель)

### ✅ Шаг 3: Запустите backend

**Вариант A: Всё вместе (рекомендуется)**
```bash
python main_combined.py
```

**Проверка:**
- [ ] Бот запустился (видите "AI Barber Bot + Web API запускается...")
- [ ] API доступен: http://localhost:8000
- [ ] Swagger docs: http://localhost:8000/docs
- [ ] Health check: http://localhost:8000/health возвращает 200

**Вариант B: Только Web API** (без бота)
```bash
python web_app.py
```

---

## 🎨 Frontend Setup

### ✅ Шаг 4: Установите Node.js зависимости

```bash
cd frontend
npm install
```

**Проверка:**
- [ ] `node_modules/` создалась
- [ ] Нет ошибок при установке
- [ ] Версия Node: 18+ (`node --version`)

### ✅ Шаг 5: Запустите frontend dev server

```bash
npm run dev
```

**Проверка:**
- [ ] Dev server запустился на http://localhost:3000
- [ ] Страница открывается в браузере
- [ ] Видите интерфейс "BarberAI"
- [ ] Нет ошибок в browser console

---

## 🧪 Локальное тестирование

### ✅ Шаг 6: Протестируйте в браузере

Откройте: http://localhost:3000

**Проверка функционала:**
- [ ] Видите список стилей (Fade, Crop, Pompadour...)
- [ ] Можете выбрать стиль (карточка подсвечивается)
- [ ] Можете загрузить фото (drag & drop или клик)
- [ ] Видите preview загруженного фото
- [ ] Кнопка "Примерить стиль" активна
- [ ] При клике начинается обработка (loader)
- [ ] Получаете результат (может занять до 30 сек)
- [ ] Видите кнопки "Скачать" и "Ещё раз"

**API тестирование:**
```bash
# Проверка списка стилей
curl http://localhost:8000/api/styles

# Должно вернуть JSON со списком стилей
```

### ✅ Шаг 7: Тестирование в Telegram

**7.1. Установите ngrok**

Windows:
```bash
choco install ngrok
```

Mac:
```bash
brew install ngrok
```

Linux:
```bash
snap install ngrok
```

**7.2. Создайте туннель**

```bash
ngrok http 3000
```

Скопируйте HTTPS URL (например, `https://abc123.ngrok.io`)

**7.3. Настройте бота в @BotFather**

1. Откройте [@BotFather](https://t.me/BotFather)
2. Отправьте: `/setmenubutton`
3. Выберите своего бота
4. Введите текст кнопки: `🎨 Примерить причёску`
5. Введите URL: `https://abc123.ngrok.io`

**7.4. Проверка в Telegram**

- [ ] Откройте бота в Telegram
- [ ] Видите кнопку меню "🎨 Примерить причёску"
- [ ] При клике открывается Mini App
- [ ] Видите ваше имя/аватар из Telegram
- [ ] Все функции работают (выбор, загрузка, обработка)
- [ ] Haptic feedback работает (вибрация при нажатиях)

---

## 🚀 Деплой в продакшен

### ✅ Шаг 8: Backend деплой

**VPS (Ubuntu/Debian):**

```bash
# 1. Клонировать проект
git clone your-repo
cd ai-barber-bot2

# 2. Установить зависимости
pip install -r requirements.txt

# 3. Настроить .env
nano .env

# 4. Создать systemd service
sudo nano /etc/systemd/system/barber-bot.service

# 5. Запустить
sudo systemctl enable barber-bot
sudo systemctl start barber-bot
```

**Проверка:**
- [ ] Backend работает: `sudo systemctl status barber-bot`
- [ ] API доступен: `curl http://localhost:8000/health`
- [ ] Логи без ошибок: `sudo journalctl -u barber-bot -f`

**Docker:**

```bash
docker build -t barber-ai .
docker run -d -p 8000:8000 --env-file .env barber-ai
```

**Проверка:**
- [ ] Контейнер запущен: `docker ps`
- [ ] Логи без ошибок: `docker logs <container-id>`

### ✅ Шаг 9: Frontend деплой

**9.1. Сборка**

```bash
cd frontend
echo "VITE_API_URL=https://your-backend-domain.com/api" > .env
npm run build
```

**Проверка:**
- [ ] Директория `dist/` создалась
- [ ] Внутри `dist/` есть `index.html` и `assets/`

**9.2. Деплой на Vercel (рекомендуется)**

```bash
npm install -g vercel
vercel --prod
```

**Проверка:**
- [ ] Получили production URL
- [ ] Сайт открывается
- [ ] API calls работают

**9.3. Деплой на Netlify**

```bash
npm install -g netlify-cli
netlify deploy --prod --dir=dist
```

**Проверка:**
- [ ] Получили production URL
- [ ] Сайт открывается

### ✅ Шаг 10: Обновите @BotFather

```
/setmenubutton
[выберите бота]
Текст кнопки: 🎨 Примерить причёску
URL: https://your-production-frontend.com
```

**Проверка:**
- [ ] URL обновлён в боте
- [ ] Mini App открывается из Telegram
- [ ] Все функции работают в продакшене

---

## 🔧 Мониторинг и поддержка

### ✅ Шаг 11: Настройте мониторинг

**Backend:**
- [ ] Логи настроены (файл + rotation)
- [ ] Health check endpoint работает
- [ ] Мониторинг uptime (UptimeRobot, Pingdom)
- [ ] Error tracking (Sentry, опционально)

**Frontend:**
- [ ] Analytics (Google Analytics, опционально)
- [ ] Error tracking (Sentry, LogRocket, опционально)
- [ ] Performance monitoring (Web Vitals)

### ✅ Шаг 12: Документация

- [ ] Команда обучена работе с ботом
- [ ] Документация доступна (README, WEBAPP_SETUP)
- [ ] Известны контакты для поддержки
- [ ] Резервная копия БД настроена

---

## 📋 Финальная проверка

### Функциональность:
- [ ] ✅ Telegram бот работает (все команды)
- [ ] ✅ Mini App открывается в Telegram
- [ ] ✅ Выбор стиля работает
- [ ] ✅ Загрузка фото работает
- [ ] ✅ AI обработка работает (получаете результат)
- [ ] ✅ Скачивание результата работает
- [ ] ✅ Rate limiting работает (30 сек между запросами)
- [ ] ✅ Обработка ошибок работает (понятные сообщения)

### Производительность:
- [ ] ✅ Обработка фото занимает < 30 секунд
- [ ] ✅ UI отзывчивый (нет лагов)
- [ ] ✅ Backend отвечает < 1 сек (кроме AI запросов)

### Безопасность:
- [ ] ✅ `.env` файл не в git
- [ ] ✅ API keys в безопасности
- [ ] ✅ HTTPS настроен для Mini App
- [ ] ✅ CORS настроен правильно

### UX:
- [ ] ✅ Дизайн адаптивный (мобильные устройства)
- [ ] ✅ Тексты понятные и на русском
- [ ] ✅ Haptic feedback работает
- [ ] ✅ Уведомления (toast) информативные
- [ ] ✅ Loader показывает прогресс

---

## 🎊 Готово!

Если все пункты отмечены, ваш BarberAI Web App готов к использованию!

### Следующие шаги:
1. 📢 Анонсируйте Mini App пользователям
2. 📊 Следите за метриками (использование, ошибки)
3. 🔄 Собирайте обратную связь
4. ✨ Добавляйте новые стили в `data/styles.json`
5. 🚀 Масштабируйте при необходимости

### Поддержка:
- **Документация:** WEBAPP_SETUP.md
- **Быстрый старт:** QUICKSTART_WEBAPP.md
- **Troubleshooting:** README.md
- **Логи:** `logs/bot.log`

---

**Успешного запуска! 🎉✂️**

