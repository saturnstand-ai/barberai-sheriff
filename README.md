# 🏴‍☠️ Sheriff Barbershop - AI Barber Bot

Telegram Mini App для **Sheriff Barbershop** — примерка причёсок с помощью AI, онлайн-запись к мастерам и магазин средств ухода.

> 🔱 Это кастомизированная версия ai-barber-bot для Sheriff Barbershop с чёрно-белой премиальной темой и расширенным каталогом стрижек.

![Python](https://img.shields.io/badge/python-3.10+-blue.svg)
![Aiogram](https://img.shields.io/badge/aiogram-3.x-green.svg)
![FastAPI](https://img.shields.io/badge/fastapi-0.104+-teal.svg)
![React](https://img.shields.io/badge/react-18-blue.svg)
![License](https://img.shields.io/badge/license-MIT-orange.svg)

---

## 🚀 Запуск Sheriff-версии локально

### Быстрый старт

**1. Активация виртуального окружения:**

```bash
# Windows
.\.venv\Scripts\activate

# Linux/macOS
source .venv/bin/activate
```

**2. Запуск бекенда (порт 8001):**

```bash
uvicorn web_app:app --host 0.0.0.0 --port 8001
```

**3. Запуск фронтенда (порт 3002):**

```bash
cd frontend
npm install
npm run dev
```

**4. Открыть в браузере:**

```
http://localhost:3002
```

> ℹ️ Фронтенд автоматически проксирует `/api/*` запросы на `http://localhost:8001`

### Проверка работы

После запуска убедитесь, что:
- `GET http://localhost:3002/api/styles` возвращает список стилей (проксируется на 8001)
- `POST http://localhost:3002/api/hairstyle/try` работает без 404
- В интерфейсе отображается логотип Sheriff и чёрно-белая тема

---

## 🎉 Особенности Sheriff-версии

### Брендинг
- ✅ **Логотип Sheriff Barbershop** в шапке
- ✅ **Чёрно-белая премиальная тема** с золотыми акцентами
- ✅ **Мульти-бренд архитектура** — легко адаптировать под другого клиента

### Расширенный каталог стрижек (20 стилей)
- Фейд, Тейпер фейд
- Текстурный кропп, Удлинённый кропп
- Сайд парт, Сликбэк
- Шторы, Маллет
- Помпадур, Цезарь, Квифф
- Стрижка flow, Wolf cut
- И другие...

### Быстрые пресеты
В разделе «Быстрые пресеты» выделены ключевые стили:
- Фейд
- Текстурный кропп
- Сайд парт
- Сликбэк
- Wolf cut
- Помпадур

---

## 🎨 Telegram Mini App

Веб-интерфейс для примерки причёсок прямо в Telegram!

### Что включено:
- ✅ **FastAPI Web API** - HTTP эндпоинты для веб-клиентов
- ✅ **React фронтенд** - красивый UI с Telegram WebApp SDK
- ✅ **Единый backend** - бот и API используют один код
- ✅ **Sheriff тема** - чёрно-белый минимализм с золотом

📖 **Полная документация:** см. [QUICKSTART_WEBAPP.md](QUICKSTART_WEBAPP.md)

---

## 📋 Возможности

### 🧠 Примерка причёски (AI)
- Загрузите своё фото и посмотрите, как на вас будут смотреться разные стили стрижек
- 10 популярных стилей: Fade, Crop, Pompadour, Quiff, Undercut и другие
- Обработка через Google AI Studio Images API
- Работает в демо-режиме, если API ключ не настроен

### 🗓 Онлайн-запись
- Удобная форма записи на стрижку
- Автоматические уведомления администратору
- История всех записей в базе данных

### 🛍 Магазин средств ухода
- Каталог профессиональных средств для укладки
- Корзина и оформление заказов
- Система кэшбэка: 5% от каждого заказа
- Команда `/balance` для проверки накопленных баллов

---

## 🚀 Быстрый старт

### Требования
- Python 3.10 или выше
- Telegram Bot Token (получить у [@BotFather](https://t.me/BotFather))
- Google AI Studio API Key (опционально)

### Получение Google AI Studio API Key

1. Перейдите на [Google AI Studio](https://makersuite.google.com/app/apikey)
2. Войдите в свой Google аккаунт
3. Нажмите "Get API Key" или "Create API Key"
4. Скопируйте полученный ключ
5. Вставьте его в `.env` файл

**Модель:** `imagegeneration` - базовая модель для редактирования и генерации изображений.

**Важно:** Без API ключа бот работает в **демо-режиме** — возвращает исходное фото с watermark вместо реального редактирования.

---

## 💻 Установка и запуск

### Windows

```bash
# Клонировать/распаковать проект
cd ai-barber-bot

# Создать виртуальное окружение
python -m venv .venv

# Активировать окружение
.\.venv\Scripts\activate

# Установить зависимости
pip install -r requirements.txt

# Создать .env файл
copy .env.example .env

# Отредактировать .env - вписать TELEGRAM_TOKEN и GOOGLE_API_KEY
notepad .env

# Запустить бота
python main.py
```

### Linux / macOS

```bash
# Клонировать/распаковать проект
cd ai-barber-bot

# Создать виртуальное окружение
python3 -m venv .venv

# Активировать окружение
source .venv/bin/activate

# Установить зависимости
pip install -r requirements.txt

# Создать .env файл
cp .env.example .env

# Отредактировать .env - вписать TELEGRAM_TOKEN и GOOGLE_API_KEY
nano .env

# Запустить бота
python main.py
```

### Быстрый запуск через run.sh (Linux/macOS)

```bash
chmod +x run.sh
./run.sh
```

---

## ⚙️ Конфигурация (.env)

```env
# Обязательно: токен Telegram бота
TELEGRAM_TOKEN=1234567890:ABCdefGHIjklMNOpqrsTUVwxyz

# ID администратора (получает уведомления)
ADMIN_ID=1199870487

# Google AI Studio API Key (опционально, без него - демо-режим)
GOOGLE_API_KEY=AIzaSy...

# Модель для генерации изображений
IMAGES_MODEL=imagegeneration

# Окружение
ENV=prod
```

---

## 📊 Структура проекта

```
ai-barber-bot2/
├── main.py                    # Только Telegram бот
├── main_combined.py           # Бот + Web API вместе ← НОВОЕ
├── web_app.py                 # FastAPI приложение ← НОВОЕ
├── config.py                  # Конфигурация
├── handlers/                  # Обработчики команд
│   ├── start.py               # /start, главное меню
│   ├── booking.py             # Онлайн-запись
│   ├── hairstyle_ai.py        # AI примерка
│   └── shop.py                # Магазин
├── services/                  # Бизнес-логика
│   ├── ai_images.py           # Google AI Images API
│   ├── repo.py                # Работа с БД
│   └── utils.py               # Утилиты
├── data/
│   └── styles.json            # Стили причёсок
├── db/                        # SQLite база
│   └── barber.sqlite
├── logs/                      # Логи
│   └── bot.log
├── frontend/                  # React Mini App ← НОВОЕ
│   ├── src/
│   │   ├── components/        # UI компоненты
│   │   ├── pages/             # Страницы
│   │   ├── api/               # API клиент
│   │   └── utils/             # Telegram SDK
│   ├── package.json
│   └── vite.config.ts
├── requirements.txt           # Python зависимости
├── WEBAPP_SETUP.md            # Документация Web App ← НОВОЕ
├── QUICKSTART_WEBAPP.md       # Быстрый старт ← НОВОЕ
├── .env.example
├── .gitignore
└── README.md
```

---

## 🔧 Системные требования

### Ограничения
- Максимальный размер фото: **8 МБ**
- Форматы: **JPG, PNG**
- Rate limit: **1 AI-запрос каждые 30 секунд** на пользователя

### Демо-режим (Mock)
Бот автоматически переходит в демо-режим если:
- `GOOGLE_API_KEY` пустой или не задан
- Google AI API вернул ошибку (401, 429, 5xx)
- Превышен таймаут запроса

В демо-режиме на исходное фото накладывается watermark "ДЕМО-РЕЖИМ".

---

## 🐧 Запуск как systemd сервис (Linux)

1. Отредактируйте `systemd.service`:
   - Укажите правильные пути к проекту и Python
   - Укажите пользователя

2. Скопируйте сервис:
```bash
sudo cp systemd.service /etc/systemd/system/ai-barber-bot.service
```

3. Запустите:
```bash
sudo systemctl daemon-reload
sudo systemctl enable ai-barber-bot
sudo systemctl start ai-barber-bot
```

4. Проверьте статус:
```bash
sudo systemctl status ai-barber-bot
```

5. Логи:
```bash
sudo journalctl -u ai-barber-bot -f
```

---

## 📝 База данных

База данных создаётся автоматически при первом запуске в `db/barber.sqlite`.

### Таблицы:

**users** - Пользователи
- `id` - внутренний ID
- `tg_id` - Telegram ID
- `first_name`, `username` - данные пользователя
- `cashback` - накопленный кэшбэк

**bookings** - Записи на стрижку
- `id` - номер записи
- `user_id` - ID пользователя
- `full_name`, `phone` - контактные данные
- `dt_utc` - желаемая дата/время
- `comment` - комментарий

**orders** - Заказы из магазина
- `id` - номер заказа
- `user_id` - ID пользователя
- `items_json` - состав заказа (JSON)
- `total` - сумма заказа

---

## 🧪 Тестирование

Запуск юнит-тестов:

```bash
python -m pytest tests/ -v
```

Тест проверяет:
- Корректность кодирования/декодирования изображений
- Обработку ошибок API
- Работу демо-режима

---

## 📋 Логи

Логи сохраняются в `logs/bot.log` с автоматической ротацией (до 10 МБ, 5 файлов).

Уровень логирования: `INFO`

Просмотр в реальном времени:
```bash
tail -f logs/bot.log
```

---

## 🎨 Скриншоты и примеры

### Главное меню
- 🧠 Примерить причёску (AI)
- 🗓 Записаться онлайн
- 🛍 Магазин ухода
- 💰 Баланс кэшбэка

### Процесс примерки
1. Выбор стиля из каталога
2. Загрузка фото
3. Обработка (до 30 сек)
4. Получение результата с кнопками "Повторить" / "Другой стиль"

### Онлайн-запись
1. ФИО
2. Телефон
3. Дата и время
4. Комментарий (опционально)
5. Подтверждение + уведомление админу

### Магазин
- Каталог из 3 товаров (Пудра, Глина, Воск)
- Корзина с расчётом суммы
- Оформление заказа + начисление кэшбэка 5%

---

## 🐛 Troubleshooting

### Бот не запускается
- Проверьте `.env` файл - заполнен ли `TELEGRAM_TOKEN`
- Проверьте логи в `logs/bot.log`
- Убедитесь, что установлены все зависимости: `pip install -r requirements.txt`

### AI не работает
- Проверьте `GOOGLE_API_KEY` в `.env`
- Проверьте квоты Google AI Studio
- Убедитесь, что у вас есть интернет-соединение
- В случае проблем бот автоматически перейдёт в демо-режим

### Ошибки при установке зависимостей
- Обновите pip: `python -m pip install --upgrade pip`
- Установите build tools (Windows): Visual Studio Build Tools
- Установите dev пакеты (Linux): `sudo apt install python3-dev`

---

## 📄 Лицензия

MIT License

---

## 👨‍💻 Технологии

### Backend:
- [Aiogram 3.x](https://docs.aiogram.dev/) - Telegram Bot Framework
- [FastAPI](https://fastapi.tiangolo.com/) - Web API Framework
- [Google Gemini](https://ai.google.dev/) - AI генерация изображений
- [aiosqlite](https://github.com/omnilib/aiosqlite) - Async SQLite
- [Pillow](https://python-pillow.org/) - Image processing

### Frontend (Mini App):
- [React 18](https://react.dev/) - UI библиотека
- [TypeScript](https://www.typescriptlang.org/) - типизация
- [Vite](https://vitejs.dev/) - build tool
- [TailwindCSS](https://tailwindcss.com/) - стилизация
- [Telegram WebApp SDK](https://core.telegram.org/bots/webapps) - интеграция

---

## 📞 Поддержка

Если у вас возникли вопросы или проблемы:
1. Проверьте раздел [Troubleshooting](#-troubleshooting)
2. Изучите логи в `logs/bot.log`
3. Убедитесь, что все зависимости установлены корректно

---

**Приятного использования! ✂️💈**


## Dev ����� Cloudflare Tunnel

1. Backend: python main_combined.py
2. Frontend: cd frontend && npm install && npm run dev
3. Tunnel: cloudflared tunnel --url http://localhost:3000
4. URL �� cloudflared (��������, https://directors-yards-cape-wendy.trycloudflare.com) ������� � BotFather ��� WebApp URL.

Vite ��� �������� localhost, 127.0.0.1, ������� ngrok � *.trycloudflare.com, ������� ����?���� ��������� ����������� � � ��������, � ������ Telegram.
