# 🚨 КРИТИЧНЫЕ PROD-ФИКСЫ

**Дата:** 29 декабря 2024  
**Статус:** ✅ ГОТОВО К ДЕПЛОЮ

---

## 🎯 ПРОБЛЕМЫ

### 1. ❌ NameError: name 'Request' is not defined
**Симптом:** uvicorn падает при старте с ошибкой на строке ~2058  
**Причина:** `Request` не импортирован из FastAPI  
**Файл:** `web_app.py:16`

### 2. ❌ NameError: name 'bot' is not defined  
**Симптом:** POST `/api/telegram/download-to-chat` возвращает 500  
**Причина:** Переменная `bot` не существует в web_app.py  
**Файл:** `web_app.py:2127`

---

## ✅ РЕШЕНИЯ

### Фикс 1: Импорт Request
**Строка 16** - добавлен `Request` в импорты FastAPI:

```python
# БЫЛО:
from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Header, Depends

# СТАЛО:
from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Header, Depends, Request
```

### Фикс 2: Telegram Bot Instance
**Строки 213-233** - добавлена ленивая инициализация бота:

```python
# ============== Telegram Bot Instance ==============
# Создаём глобальный экземпляр бота для отправки файлов в чат
_telegram_bot = None

def get_telegram_bot():
    """
    Ленивая инициализация Telegram бота.
    Создаёт экземпляр только при первом вызове.
    """
    global _telegram_bot
    if _telegram_bot is None:
        from aiogram import Bot
        from aiogram.client.default import DefaultBotProperties
        from aiogram.enums import ParseMode
        
        _telegram_bot = Bot(
            token=config.TELEGRAM_TOKEN,
            default=DefaultBotProperties(parse_mode=ParseMode.HTML)
        )
        logger.info("Telegram bot instance created for web_app")
    return _telegram_bot
```

**Строка 2127** - использование бота в эндпоинте:

```python
# БЫЛО:
await bot.send_document(...)

# СТАЛО:
bot = get_telegram_bot()
await bot.send_document(...)
```

---

## 📋 ИЗМЕНЁННЫЕ ФАЙЛЫ

1. **web_app.py** - 3 изменения:
   - Строка 16: добавлен импорт `Request`
   - Строки 213-233: добавлена функция `get_telegram_bot()`
   - Строка 2127: добавлен вызов `bot = get_telegram_bot()`

---

## 🚀 ДЕПЛОЙ (Windows PowerShell)

### Шаг 1: Проверка синтаксиса (локально)
```powershell
python -m py_compile web_app.py
# Должно пройти без ошибок
```

### Шаг 2: Загрузка на сервер
```powershell
scp web_app.py root@144.31.74.211:/tmp/web_app.py.critical_fix
```

### Шаг 3: Деплой на сервере
```bash
ssh root@144.31.74.211

# Переход в директорию проекта
cd /opt/iabarber.sheriff

# Бэкап текущей версии
cp web_app.py web_app.py.backup_$(date +%Y%m%d_%H%M%S)

# Деплой нового файла
mv /tmp/web_app.py.critical_fix web_app.py

# Проверка прав доступа
chown caddy:caddy web_app.py
chmod 640 web_app.py

# Проверка синтаксиса на сервере
python3 -m py_compile web_app.py

# Перезапуск сервиса
systemctl restart barberai.service

# Проверка статуса
systemctl status barberai.service
```

---

## ✅ КРИТЕРИИ ГОТОВНОСТИ

### 1. Синтаксис
```bash
python3 -m py_compile web_app.py
# Exit code: 0
```

### 2. Сервис запущен
```bash
systemctl status barberai.service
# Active: active (running)
```

### 3. API доступен
```bash
curl https://sheriff24.ru/api/telegram/whoami
# Не должно быть 502 Bad Gateway
```

### 4. Эндпоинт работает
```bash
# Из Telegram Mini App нажать "Скачать"
# Должен вызваться POST /api/telegram/download-to-chat
# Файл должен прийти в чат (или понятная ошибка если нет initData)
```

---

## 🔍 ПРОВЕРКА ПОСЛЕ ДЕПЛОЯ

### 1. Проверка логов uvicorn
```bash
journalctl -u barberai.service -n 50 --no-pager
# Не должно быть "NameError: name 'Request' is not defined"
```

### 2. Проверка whoami endpoint
```bash
curl -I https://sheriff24.ru/api/telegram/whoami
# HTTP/1.1 200 OK
```

### 3. Проверка download-to-chat (из Telegram)
- Открыть Mini App в Telegram
- Сгенерировать стрижку
- Нажать кнопку "Скачать"
- Проверить логи:
```bash
journalctl -u barberai.service -f | grep "download-to-chat"
# Должно быть: "Successfully sent to user {user_id}"
# НЕ должно быть: "name 'bot' is not defined"
```

---

## 🔄 ОТКАТ (если что-то пошло не так)

```bash
ssh root@144.31.74.211
cd /opt/iabarber.sheriff

# Найти последний бэкап
ls -lt web_app.py.backup_*

# Восстановить
cp web_app.py.backup_YYYYMMDD_HHMMSS web_app.py

# Перезапустить
systemctl restart barberai.service
systemctl status barberai.service
```

---

## 📊 ТЕХНИЧЕСКИЕ ДЕТАЛИ

### Почему ленивая инициализация?
- `web_app.py` запускается через uvicorn отдельно от `main.py`
- `main.py` создаёт свой экземпляр бота для Telegram handlers
- `web_app.py` нужен свой экземпляр для отправки файлов через API
- Ленивая инициализация экономит ресурсы (бот создаётся только при первом вызове)

### Почему не app.state?
- `app.state` требует startup event handler
- Ленивая инициализация проще и надёжнее
- Не требует изменений в структуре приложения

### Безопасность
- ✅ Токены не логируются
- ✅ Используется существующий `config.TELEGRAM_TOKEN`
- ✅ Никаких новых переменных окружения
- ✅ Минимальные изменения кода

---

## 📝 CHANGELOG

**v2024.12.29.1 - Critical Prod Fixes**
- ✅ Добавлен импорт `Request` из FastAPI
- ✅ Добавлена функция `get_telegram_bot()` для ленивой инициализации
- ✅ Исправлен эндпоинт `/api/telegram/download-to-chat`
- ✅ Проверен синтаксис: `python -m py_compile web_app.py` - OK

---

**Автор:** Senior Python/FastAPI Engineer  
**Проверено:** Синтаксис OK, готово к продакшену
