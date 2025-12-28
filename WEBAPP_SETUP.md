# 🚀 BarberAI Web App - Полная документация

## 📋 Содержание

1. [Архитектура проекта](#архитектура-проекта)
2. [Установка и запуск](#установка-и-запуск)
3. [Разработка](#разработка)
4. [Деплой в продакшен](#деплой-в-продакшен)
5. [Telegram Mini App интеграция](#telegram-mini-app-интеграция)
6. [API документация](#api-документация)

---

## 🏗️ Архитектура проекта

Проект состоит из двух частей, работающих вместе:

### Backend (Python)
- **Telegram Bot** (aiogram 3.x) - бот для Telegram
- **FastAPI Web API** - HTTP API для Mini App
- **Общие сервисы** - `AIImagesService`, `Database`, Rate Limiting

### Frontend (React + TypeScript)
- **Telegram Mini App** - веб-интерфейс в Telegram
- **React 18** + TypeScript
- **TailwindCSS** - стилизация
- **Vite** - сборка

```
ai-barber-bot2/
├── backend (Python)
│   ├── main.py              # Только Telegram бот
│   ├── main_combined.py     # Бот + Web API вместе
│   ├── web_app.py           # FastAPI приложение
│   ├── handlers/            # Обработчики бота
│   ├── services/            # AI сервисы
│   └── config.py            # Конфигурация
│
└── frontend/ (React)
    ├── src/
    │   ├── components/      # UI компоненты
    │   ├── pages/           # Страницы
    │   ├── api/             # API клиент
    │   ├── utils/           # Утилиты (Telegram SDK)
    │   └── types/           # TypeScript типы
    ├── package.json
    └── vite.config.ts
```

---

## 🔧 Установка и запуск

### Предварительные требования

- **Python 3.10+**
- **Node.js 18+** и npm
- **Google AI API Key** ([получить здесь](https://aistudio.google.com/))
- **Telegram Bot Token** ([создать через @BotFather](https://t.me/BotFather))

### 1. Backend Setup

```bash
# Переход в корень проекта
cd ai-barber-bot2

# Установка Python зависимостей
pip install -r requirements.txt

# Создание .env файла
cp .env.example .env

# Редактирование .env (добавьте свои ключи)
nano .env
```

Содержимое `.env`:
```env
TELEGRAM_TOKEN=your_telegram_bot_token_here
GOOGLE_API_KEY=your_google_ai_api_key_here
IMAGES_MODEL=gemini-2.0-flash-exp
ADMIN_ID=your_telegram_user_id  # опционально
ENV=dev
```

### 2. Frontend Setup

```bash
# Переход в директорию фронтенда
cd frontend

# Установка зависимостей
npm install

# Создание .env (опционально, для кастомного API URL)
cp .env.example .env
```

---

## 🛠️ Разработка

### Вариант 1: Всё вместе (рекомендуется)

**Терминал 1** - Backend (Бот + API):
```bash
# В корне проекта
python main_combined.py
```

Запустится:
- ✅ Telegram бот на polling
- ✅ FastAPI на http://localhost:8000
- ✅ Swagger UI: http://localhost:8000/docs

**Терминал 2** - Frontend:
```bash
cd frontend
npm run dev
```

Откроется: http://localhost:3000

Vite автоматически проксирует `/api/*` на `http://localhost:8000/api/*`

### Вариант 2: Раздельный запуск

**Backend только Web API** (без бота):
```bash
python web_app.py
```

**Backend только Бот** (без Web API):
```bash
python main.py
```

**Frontend**:
```bash
cd frontend
npm run dev
```

---

## 🌐 Локальное тестирование Telegram Mini App

### Способ 1: Через Telegram Bot (локальный ngrok туннель)

1. **Установите ngrok**:
```bash
# Windows
choco install ngrok

# Mac
brew install ngrok

# Linux
snap install ngrok
```

2. **Запустите туннель**:
```bash
# Запустите frontend
cd frontend && npm run dev

# В другом терминале создайте туннель
ngrok http 3000
```

Вы получите публичный URL типа: `https://abc123.ngrok.io`

3. **Настройте бота**:

Отправьте команду @BotFather:
```
/setmenubutton
[выберите вашего бота]
[введите название кнопки]: Примерить причёску
[введите URL]: https://abc123.ngrok.io
```

4. **Откройте бота в Telegram** и нажмите кнопку меню!

### Способ 2: Через браузер (для разработки UI)

Просто откройте: http://localhost:3000

Будет работать mock данные пользователя для тестирования UI.

---

## 📦 Деплой в продакшен

### Backend

#### Вариант A: VPS (Ubuntu/Debian)

```bash
# 1. Клонируйте репозиторий
git clone your-repo-url
cd ai-barber-bot2

# 2. Установите зависимости
sudo apt update
sudo apt install python3.10 python3-pip
pip install -r requirements.txt

# 3. Настройте .env
nano .env

# 4. Создайте systemd service
sudo nano /etc/systemd/system/barber-bot.service
```

Содержимое `barber-bot.service`:
```ini
[Unit]
Description=BarberAI Bot and Web API
After=network.target

[Service]
Type=simple
User=your_user
WorkingDirectory=/path/to/ai-barber-bot2
Environment="PATH=/path/to/venv/bin"
ExecStart=/usr/bin/python3 main_combined.py
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

```bash
# 5. Запустите сервис
sudo systemctl enable barber-bot
sudo systemctl start barber-bot
sudo systemctl status barber-bot
```

#### Вариант B: Docker

```dockerfile
# Dockerfile
FROM python:3.10-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000

CMD ["python", "main_combined.py"]
```

```bash
# Сборка и запуск
docker build -t barber-ai .
docker run -d -p 8000:8000 --env-file .env barber-ai
```

### Frontend

#### 1. Сборка для продакшена

```bash
cd frontend

# Установить правильный API URL
echo "VITE_API_URL=https://your-api-domain.com/api" > .env

# Собрать
npm run build
```

Результат в `frontend/dist/`

#### 2. Деплой на Vercel (рекомендуется)

```bash
npm install -g vercel
vercel --prod
```

Или через GitHub:
1. Загрузите проект на GitHub
2. Зайдите на [vercel.com](https://vercel.com)
3. Import repository
4. Root Directory: `frontend`
5. Environment Variables:
   - `VITE_API_URL`: `https://your-backend.com/api`
6. Deploy!

#### 3. Деплой на Netlify

```bash
npm install -g netlify-cli
cd frontend
netlify deploy --prod --dir=dist
```

#### 4. Деплой на собственный сервер (nginx)

```bash
# Скопируйте dist на сервер
scp -r frontend/dist/* user@server:/var/www/barber-ai/

# Настройте nginx
sudo nano /etc/nginx/sites-available/barber-ai
```

Конфигурация nginx:
```nginx
server {
    listen 80;
    server_name your-domain.com;

    root /var/www/barber-ai;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    # Проксирование API на backend
    location /api/ {
        proxy_pass http://localhost:8000/api/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/barber-ai /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

---

## 📱 Telegram Mini App интеграция

### Настройка Mini App в BotFather

1. Откройте [@BotFather](https://t.me/BotFather)

2. Команда для установки кнопки в меню:
```
/setmenubutton
[выберите бота]
Текст кнопки: 🎨 Примерить причёску
URL: https://your-frontend-domain.com
```

3. Команда для описания:
```
/setdescription
[выберите бота]
Описание: BarberAI - примерь причёску с помощью AI! Просто загрузи фото и выбери стиль.
```

4. Команда для короткого описания:
```
/setabouttext
[выберите бота]
Текст: AI-бот для примерки причёсок
```

### Использование Telegram WebApp SDK

SDK подключён в `frontend/index.html`:
```html
<script src="https://telegram.org/js/telegram-web-app.js"></script>
```

Методы доступны через `window.Telegram.WebApp`:

```typescript
// Инициализация
Telegram.WebApp.ready();
Telegram.WebApp.expand();

// Получить данные пользователя
const user = Telegram.WebApp.initDataUnsafe.user;

// Haptic feedback
Telegram.WebApp.HapticFeedback.impactOccurred('medium');

// Закрыть приложение
Telegram.WebApp.close();
```

Всё это обёрнуто в утилиты в `frontend/src/utils/telegram.ts`

---

## 🔌 API документация

### Базовый URL

- Development: `http://localhost:8000/api`
- Production: `https://your-domain.com/api`

### Endpoints

#### 1. GET `/api/styles`

Получить список стилей.

**Response:**
```json
{
  "styles": [
    {
      "id": "fade",
      "title": "Fade",
      "prompt_hint": "короткие виски, плавный переход"
    }
  ]
}
```

#### 2. POST `/api/hairstyle/try`

Примерить причёску.

**Request (multipart/form-data):**
- `photo`: File (JPG/PNG, до 8 МБ)
- `style_id`: string
- `user_id`: string (опционально)

**Response:**
- Content-Type: `image/png`
- Бинарные данные изображения

**Errors:**
- `400` - Invalid file format
- `413` - File too large
- `429` - Rate limit exceeded
- `500` - Processing error

#### 3. POST `/api/hairstyle/try-base64`

Альтернатива - возвращает base64.

**Response:**
```json
{
  "success": true,
  "image_base64": "iVBORw0KGgoAAAANS..."
}
```

---

## 🐛 Troubleshooting

### Backend

**Проблема:** `AIImagesError: Google API key не настроен`
- **Решение:** Проверьте `.env`, убедитесь что `GOOGLE_API_KEY` задан

**Проблема:** `ModuleNotFoundError: No module named 'fastapi'`
- **Решение:** `pip install -r requirements.txt`

**Проблема:** Rate limit 429
- **Решение:** Увеличьте `RATE_LIMIT_SECONDS` в `config.py`

### Frontend

**Проблема:** API calls fail with CORS error
- **Решение:** Проверьте, что Vite proxy настроен (`vite.config.ts`)

**Проблема:** `window.Telegram is undefined`
- **Решение:** Убедитесь что `telegram-web-app.js` загружен в `index.html`

**Проблема:** Photo upload fails
- **Решение:** Проверьте размер файла (макс 8 МБ), формат (JPG/PNG)

---

## 📝 Дополнительные ресурсы

- [FastAPI Docs](https://fastapi.tiangolo.com/)
- [Aiogram 3.x Docs](https://docs.aiogram.dev/)
- [Telegram Mini Apps Guide](https://core.telegram.org/bots/webapps)
- [Google AI Studio](https://aistudio.google.com/)
- [React Documentation](https://react.dev/)
- [Vite Documentation](https://vitejs.dev/)
- [TailwindCSS](https://tailwindcss.com/)

---

## 🤝 Support

Если возникли проблемы:

1. Проверьте логи backend: `logs/bot.log`
2. Проверьте браузерную консоль для frontend
3. Откройте issue в GitHub

---

## 📜 License

MIT License - см. LICENSE файл

---

**Готово! 🎉 Ваш BarberAI Mini App готов к запуску!**

