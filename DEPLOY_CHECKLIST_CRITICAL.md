# ✅ ЧЕКЛИСТ ДЕПЛОЯ КРИТИЧНЫХ ФИКСОВ

**Дата:** 29 декабря 2024  
**Версия:** v2024.12.29.1

---

## 📋 ПЕРЕД ДЕПЛОЕМ

- [x] Синтаксис проверен локально: `python -m py_compile web_app.py` ✅
- [x] Изменения минимальны (только web_app.py)
- [x] Нет утечек секретов (токены не логируются)
- [x] Нет разрушительных команд (rm -rf, очистка /opt)
- [x] Создан скрипт деплоя (bash + PowerShell)
- [x] Создана документация (CRITICAL_PROD_FIXES.md)
- [x] Создан план отката

---

## 🚀 ДЕПЛОЙ (выполнить по порядку)

### Шаг 1: Проверка локально
```powershell
python -m py_compile web_app.py
```
- [ ] Exit code: 0
- [ ] Нет ошибок синтаксиса

### Шаг 2: Загрузка на сервер
```powershell
scp web_app.py root@144.31.74.211:/tmp/web_app.py.critical_fix
```
- [ ] Файл загружен успешно

### Шаг 3: Бэкап на сервере
```bash
ssh root@144.31.74.211
cd /opt/iabarber.sheriff
cp web_app.py web_app.py.backup_$(date +%Y%m%d_%H%M%S)
```
- [ ] Бэкап создан
- [ ] Записан timestamp бэкапа: `__________________`

### Шаг 4: Деплой файла
```bash
mv /tmp/web_app.py.critical_fix web_app.py
chown caddy:caddy web_app.py
chmod 640 web_app.py
```
- [ ] Файл перемещён
- [ ] Права установлены

### Шаг 5: Проверка синтаксиса на сервере
```bash
python3 -m py_compile web_app.py
```
- [ ] Exit code: 0
- [ ] Нет ошибок

### Шаг 6: Перезапуск сервиса
```bash
systemctl restart barberai.service
sleep 3
systemctl status barberai.service
```
- [ ] Сервис перезапущен
- [ ] Статус: `active (running)`

---

## ✅ ПРОВЕРКА ПОСЛЕ ДЕПЛОЯ

### 1. Проверка сервиса
```bash
systemctl status barberai.service --no-pager -l
```
- [ ] Active: active (running)
- [ ] Нет ошибок в последних строках

### 2. Проверка логов
```bash
journalctl -u barberai.service -n 50 --no-pager
```
- [ ] Нет "NameError: name 'Request' is not defined"
- [ ] Нет "NameError: name 'bot' is not defined"
- [ ] Сервис стартовал нормально

### 3. Проверка API whoami
```bash
curl -I https://sheriff24.ru/api/telegram/whoami
```
- [ ] HTTP/1.1 200 OK (не 502 Bad Gateway)

### 4. Проверка JSON response
```bash
curl https://sheriff24.ru/api/telegram/whoami
```
- [ ] Возвращает JSON
- [ ] Нет ошибок 500

### 5. Проверка download-to-chat (из Telegram)
**Действия:**
1. Открыть Telegram Mini App
2. Сгенерировать стрижку
3. Нажать кнопку "Скачать"

**Проверка логов:**
```bash
journalctl -u barberai.service -f | grep "download-to-chat"
```
- [ ] Видно "[download-to-chat] ===== REQUEST START ====="
- [ ] Видно "Successfully sent to user {user_id}"
- [ ] НЕТ "name 'bot' is not defined"
- [ ] Файл пришёл в Telegram чат

---

## 🎯 КРИТЕРИИ УСПЕХА

Все 4 критерия должны быть выполнены:

1. **Синтаксис:** `python3 -m py_compile web_app.py` → Exit code 0
   - [ ] ✅ Выполнено

2. **Сервис:** `systemctl status barberai.service` → active (running)
   - [ ] ✅ Выполнено

3. **API:** `curl https://sheriff24.ru/api/telegram/whoami` → не 502
   - [ ] ✅ Выполнено

4. **Download:** Кнопка "Скачать" → файл в чат (или понятная ошибка)
   - [ ] ✅ Выполнено

---

## 🔄 ОТКАТ (если что-то пошло не так)

### Быстрый откат
```bash
ssh root@144.31.74.211
cd /opt/iabarber.sheriff

# Найти последний бэкап
ls -lt web_app.py.backup_*

# Восстановить (заменить timestamp)
cp web_app.py.backup_YYYYMMDD_HHMMSS web_app.py

# Перезапустить
systemctl restart barberai.service
systemctl status barberai.service
```

### Проверка после отката
- [ ] Сервис запущен
- [ ] API работает
- [ ] Логи чистые

---

## 📊 РЕЗУЛЬТАТЫ ДЕПЛОЯ

**Дата деплоя:** `__________________`  
**Время деплоя:** `__________________`  
**Timestamp бэкапа:** `__________________`

**Статус:**
- [ ] ✅ Успешно
- [ ] ⚠️ Успешно с замечаниями
- [ ] ❌ Откат выполнен

**Замечания:**
```
_________________________________________________________________
_________________________________________________________________
_________________________________________________________________
```

---

## 📝 ПОДПИСЬ

**Выполнил:** `__________________`  
**Дата:** `__________________`  
**Время:** `__________________`

---

**Документация:**
- CRITICAL_PROD_FIXES.md - полное описание
- CRITICAL_FIXES_DIFF.md - детальный diff
- QUICK_DEPLOY_CRITICAL.txt - краткая инструкция
