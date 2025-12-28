# 📖 BarberAI Web App - Быстрая справка

## 🚀 Команды запуска

### Backend

```bash
# Бот + API вместе (рекомендуется)
python main_combined.py

# Только бот
python main.py

# Только API
python web_app.py
```

### Frontend

```bash
cd frontend

# Dev сервер
npm run dev

# Сборка для продакшена
npm run build

# Preview сборки
npm run preview
```

---

## 🔗 URLs

| Сервис | URL | Описание |
|--------|-----|----------|
| Backend API | http://localhost:8000 | FastAPI сервер |
| Swagger Docs | http://localhost:8000/docs | API документация |
| Health Check | http://localhost:8000/health | Проверка статуса |
| Frontend Dev | http://localhost:3000 | React dev server |

---

## 📡 API Endpoints

### GET `/api/styles`
Получить список стилей причёсок.

**Response:**
```json
{
  "styles": [
    {
      "id": "fade",
      "title": "Fade",
      "prompt_hint": "короткие виски..."
    }
  ]
}
```

### POST `/api/hairstyle/try`
Примерить причёску на фото.

**Request (multipart/form-data):**
- `photo`: File (JPG/PNG)
- `style_id`: string
- `user_id`: string (optional)

**Response:**
- Content-Type: `image/png`
- Binary image data

**Errors:**
- 400: Invalid file
- 413: File too large
- 429: Rate limit
- 500: Processing error

---

## 🧪 Тестирование

### Локально (браузер)
```bash
# Terminal 1: Backend
python main_combined.py

# Terminal 2: Frontend
cd frontend && npm run dev

# Откройте: http://localhost:3000
```

### В Telegram (ngrok)
```bash
# Terminal 1: Backend
python main_combined.py

# Terminal 2: Frontend
cd frontend && npm run dev

# Terminal 3: Туннель
ngrok http 3000

# Используйте ngrok URL в @BotFather
```

---

## 🐛 Troubleshooting

### Backend не запускается
```bash
pip install --upgrade pip
pip install -r requirements.txt
python main_combined.py
```

### Frontend не запускается
```bash
cd frontend
rm -rf node_modules package-lock.json
npm install
npm run dev
```

### API недоступно
```bash
# Проверьте здоровье
curl http://localhost:8000/health

# Проверьте порт
netstat -ano | findstr :8000  # Windows
lsof -i :8000                 # Mac/Linux
```

### CORS ошибки
Убедитесь что:
- Backend запущен на порту 8000
- Frontend использует правильный proxy (vite.config.ts)
- Или установлен правильный `VITE_API_URL`

### Telegram Mini App не открывается
- URL должен быть HTTPS (ngrok даёт HTTPS)
- URL должен быть доступен извне
- Проверьте настройки в @BotFather

---

## 📁 Ключевые файлы

### Backend
| Файл | Назначение |
|------|-----------|
| `web_app.py` | FastAPI приложение |
| `main_combined.py` | Запуск бота + API |
| `services/ai_images.py` | AI сервис (общий) |
| `config.py` | Конфигурация |
| `.env` | Секреты |

### Frontend
| Файл | Назначение |
|------|-----------|
| `src/pages/HairstyleStudio.tsx` | Главная страница |
| `src/api/client.ts` | API клиент |
| `src/utils/telegram.ts` | Telegram SDK |
| `vite.config.ts` | Vite конфиг + proxy |
| `tailwind.config.js` | Tailwind цвета |

---

## 🔐 Environment Variables

### Backend (.env)
```env
TELEGRAM_TOKEN=bot_token_here
GOOGLE_API_KEY=google_api_key_here
IMAGES_MODEL=gemini-2.0-flash-exp
ADMIN_ID=your_telegram_id
ENV=dev
```

### Frontend (frontend/.env)
```env
VITE_API_URL=/api  # dev (через proxy)
# или
VITE_API_URL=https://your-api.com/api  # prod
```

---

## 🚢 Деплой (краткая версия)

### Backend на VPS
```bash
git clone repo && cd ai-barber-bot2
pip install -r requirements.txt
nano .env  # настроить
sudo nano /etc/systemd/system/barber-bot.service
sudo systemctl enable barber-bot
sudo systemctl start barber-bot
```

### Frontend на Vercel
```bash
cd frontend
echo "VITE_API_URL=https://api.example.com/api" > .env
npm run build
vercel --prod
```

### Обновить @BotFather
```
/setmenubutton
Текст: 🎨 Примерить причёску
URL: https://your-frontend.vercel.app
```

---

## 📊 Структура (упрощённая)

```
ai-barber-bot2/
├── Backend
│   ├── main_combined.py    # Запуск всего
│   ├── web_app.py          # FastAPI
│   ├── handlers/           # Бот handlers
│   └── services/           # AI сервисы
│
└── Frontend
    └── frontend/
        ├── src/
        │   ├── pages/      # HairstyleStudio
        │   ├── components/ # UI
        │   ├── api/        # API client
        │   └── utils/      # Telegram SDK
        └── package.json
```

---

## 🎨 Кастомизация

### Добавить новый стиль
Отредактируйте `data/styles.json`:
```json
{
  "id": "new-style",
  "title": "New Style",
  "prompt_hint": "description here"
}
```

### Изменить цвета
Отредактируйте `frontend/tailwind.config.js`:
```js
colors: {
  barber: {
    bg: '#0a0a0a',
    accent: '#d4af37',
    // ...
  }
}
```

### Изменить rate limit
Отредактируйте `config.py`:
```python
RATE_LIMIT_SECONDS: int = 30  # секунд
```

---

## 📚 Документация

| Файл | Описание |
|------|----------|
| `QUICKSTART_WEBAPP.md` | Быстрый старт (3 шага) |
| `WEBAPP_SETUP.md` | Полная документация (70+ стр) |
| `WEBAPP_SUMMARY.md` | Итоговый отчёт |
| `IMPLEMENTATION_CHECKLIST.md` | Checklist внедрения |
| `frontend/README.md` | Frontend документация |
| `README.md` | Основной README |

---

## 🆘 Помощь

1. **Ошибки backend:** `logs/bot.log`
2. **Ошибки frontend:** Browser DevTools Console
3. **API docs:** http://localhost:8000/docs
4. **Не работает?** См. WEBAPP_SETUP.md раздел Troubleshooting

---

**Этого файла достаточно для быстрого старта! 🚀**

Для деталей см. другие документы.

