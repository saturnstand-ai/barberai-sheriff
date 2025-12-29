# 🚨 Критичные Prod-Фиксы - README

**Версия:** v2024.12.29.1  
**Дата:** 29 декабря 2024  
**Статус:** ✅ Готово к деплою

---

## 📖 Описание

Этот пакет содержит критичные фиксы для продакшен-багов в BarberAI Sheriff (FastAPI + python-telegram-bot).

### Проблемы
1. **NameError: name 'Request' is not defined** - uvicorn падает при старте
2. **NameError: name 'bot' is not defined** - эндпоинт `/api/telegram/download-to-chat` возвращает 500

### Решения
1. Добавлен импорт `Request` из FastAPI
2. Добавлена функция `get_telegram_bot()` для ленивой инициализации бота

---

## 📦 Содержимое пакета

### Основные файлы
- **web_app.py** - исправленный файл с фиксами

### Документация
- **CRITICAL_PROD_FIXES.md** - полное описание проблем и решений
- **CRITICAL_FIXES_DIFF.md** - детальный diff всех изменений
- **CRITICAL_FIXES_SUMMARY.txt** - краткая сводка (ASCII art)
- **QUICK_DEPLOY_CRITICAL.txt** - быстрая инструкция для деплоя

### Скрипты деплоя
- **deploy_critical_prod_fixes.sh** - bash скрипт для Linux/Mac
- **deploy_critical_prod_fixes.ps1** - PowerShell скрипт для Windows

### Чеклисты
- **DEPLOY_CHECKLIST_CRITICAL.md** - пошаговый чеклист деплоя

---

## 🚀 Быстрый старт

### Windows (PowerShell)
```powershell
# Автоматический деплой
.\deploy_critical_prod_fixes.ps1

# Или ручной
python -m py_compile web_app.py
scp web_app.py root@144.31.74.211:/tmp/web_app.py.critical_fix
ssh root@144.31.74.211
# ... см. QUICK_DEPLOY_CRITICAL.txt
```

### Linux/Mac (Bash)
```bash
# Автоматический деплой
chmod +x deploy_critical_prod_fixes.sh
./deploy_critical_prod_fixes.sh

# Или ручной
python -m py_compile web_app.py
scp web_app.py root@144.31.74.211:/tmp/web_app.py.critical_fix
ssh root@144.31.74.211
# ... см. QUICK_DEPLOY_CRITICAL.txt
```

---

## ✅ Проверка перед деплоем

```bash
# Синтаксис
python -m py_compile web_app.py
# Exit code: 0 ✅

# Изменения
git diff web_app.py
# Только 3 изменения ✅
```

---

## 🔍 Проверка после деплоя

```bash
# 1. Сервис запущен
systemctl status barberai.service
# Active: active (running) ✅

# 2. API доступен
curl https://sheriff24.ru/api/telegram/whoami
# HTTP 200 ✅

# 3. Логи чистые
journalctl -u barberai.service -n 50 --no-pager
# Нет "NameError" ✅

# 4. Download работает
# Telegram Mini App → Сгенерировать → Скачать
# Файл приходит в чат ✅
```

---

## 🔄 Откат

```bash
ssh root@144.31.74.211
cd /opt/iabarber.sheriff
ls -lt web_app.py.backup_*
cp web_app.py.backup_YYYYMMDD_HHMMSS web_app.py
systemctl restart barberai.service
```

---

## 📊 Технические детали

### Изменённые файлы
- `web_app.py` (3 изменения, ~25 строк добавлено)

### Затронутые эндпоинты
- `POST /api/telegram/download-to-chat` - исправлен
- Все эндпоинты с `request: Request` - исправлены

### Безопасность
- ✅ Токены не логируются
- ✅ Используется существующий `config.TELEGRAM_TOKEN`
- ✅ Никаких новых переменных окружения
- ✅ Минимальные изменения кода

---

## 📚 Дополнительная информация

### Почему ленивая инициализация?
- `web_app.py` запускается через uvicorn отдельно от `main.py`
- `main.py` создаёт свой экземпляр бота для Telegram handlers
- `web_app.py` нужен свой экземпляр для отправки файлов через API
- Ленивая инициализация экономит ресурсы

### Почему не app.state?
- `app.state` требует startup event handler
- Ленивая инициализация проще и надёжнее
- Не требует изменений в структуре приложения

---

## 🆘 Поддержка

### Если что-то пошло не так

1. **Проверьте логи:**
   ```bash
   journalctl -u barberai.service -n 100 --no-pager
   ```

2. **Проверьте синтаксис:**
   ```bash
   python3 -m py_compile web_app.py
   ```

3. **Откатите изменения:**
   ```bash
   cp web_app.py.backup_YYYYMMDD_HHMMSS web_app.py
   systemctl restart barberai.service
   ```

4. **Проверьте конфигурацию:**
   ```bash
   grep TELEGRAM_TOKEN .env
   # Должен быть установлен
   ```

---

## 📝 Changelog

**v2024.12.29.1 - Critical Prod Fixes**
- ✅ Добавлен импорт `Request` из FastAPI (строка 16)
- ✅ Добавлена функция `get_telegram_bot()` (строки 213-233)
- ✅ Исправлен эндпоинт `/api/telegram/download-to-chat` (строка 2153)
- ✅ Проверен синтаксис: `python -m py_compile web_app.py` - OK

---

## 👨‍💻 Автор

Senior Python/FastAPI Engineer

---

## 📄 Лицензия

Внутренний проект BarberAI Sheriff

---

**Готово к продакшену:** ✅  
**Последняя проверка:** 29 декабря 2024
