#!/bin/bash
# ========================================
# КРИТИЧНЫЕ PROD-ФИКСЫ - ДЕПЛОЙ СКРИПТ
# ========================================
# Дата: 2024-12-29
# Фиксы: Request import + bot instance
# ========================================

set -e  # Остановка при ошибке

SERVER="root@144.31.74.211"
PROJECT_PATH="/opt/iabarber.sheriff"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

echo "🚀 ===== КРИТИЧНЫЕ PROD-ФИКСЫ ====="
echo "📅 Timestamp: $TIMESTAMP"
echo ""

# ========================================
# ШАГ 1: ПРОВЕРКА СИНТАКСИСА (ЛОКАЛЬНО)
# ========================================
echo "🔍 Шаг 1: Проверка синтаксиса локально..."
python -m py_compile web_app.py
if [ $? -eq 0 ]; then
    echo "✅ Синтаксис OK"
else
    echo "❌ ОШИБКА: Синтаксис не прошёл проверку!"
    exit 1
fi
echo ""

# ========================================
# ШАГ 2: ЗАГРУЗКА НА СЕРВЕР
# ========================================
echo "📤 Шаг 2: Загрузка файла на сервер..."
scp web_app.py $SERVER:/tmp/web_app.py.critical_fix
if [ $? -eq 0 ]; then
    echo "✅ Файл загружен"
else
    echo "❌ ОШИБКА: Не удалось загрузить файл!"
    exit 1
fi
echo ""

# ========================================
# ШАГ 3: ДЕПЛОЙ НА СЕРВЕРЕ
# ========================================
echo "🔧 Шаг 3: Деплой на сервере..."
ssh $SERVER << 'ENDSSH'
set -e

cd /opt/iabarber.sheriff

echo "📁 Создание бэкапа..."
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
cp web_app.py web_app.py.backup_$TIMESTAMP
echo "✅ Бэкап создан: web_app.py.backup_$TIMESTAMP"

echo "🔄 Деплой нового файла..."
mv /tmp/web_app.py.critical_fix web_app.py

echo "🔐 Установка прав доступа..."
chown caddy:caddy web_app.py
chmod 640 web_app.py

echo "🔍 Проверка синтаксиса на сервере..."
python3 -m py_compile web_app.py
if [ $? -eq 0 ]; then
    echo "✅ Синтаксис OK на сервере"
else
    echo "❌ ОШИБКА: Синтаксис не прошёл проверку на сервере!"
    echo "🔄 Откат изменений..."
    cp web_app.py.backup_$TIMESTAMP web_app.py
    exit 1
fi

echo "🔄 Перезапуск сервиса..."
systemctl restart barberai.service

echo "⏳ Ожидание 3 секунды..."
sleep 3

echo "📊 Проверка статуса сервиса..."
systemctl status barberai.service --no-pager -l

ENDSSH

if [ $? -eq 0 ]; then
    echo ""
    echo "✅ ДЕПЛОЙ УСПЕШНО ЗАВЕРШЁН!"
else
    echo ""
    echo "❌ ОШИБКА ПРИ ДЕПЛОЕ!"
    exit 1
fi
echo ""

# ========================================
# ШАГ 4: ПРОВЕРКА API
# ========================================
echo "🔍 Шаг 4: Проверка API..."
echo "Проверка /api/telegram/whoami..."
curl -s -o /dev/null -w "HTTP Status: %{http_code}\n" https://sheriff24.ru/api/telegram/whoami

echo ""
echo "✅ ===== ДЕПЛОЙ ЗАВЕРШЁН ====="
echo ""
echo "📋 СЛЕДУЮЩИЕ ШАГИ:"
echo "1. Проверить логи: ssh $SERVER 'journalctl -u barberai.service -n 50 --no-pager'"
echo "2. Проверить whoami: curl https://sheriff24.ru/api/telegram/whoami"
echo "3. Протестировать download-to-chat из Telegram Mini App"
echo ""
echo "🔄 ОТКАТ (если нужно):"
echo "   ssh $SERVER 'cd $PROJECT_PATH && cp web_app.py.backup_$TIMESTAMP web_app.py && systemctl restart barberai.service'"
echo ""
