#!/bin/bash
# ========================================
# DOWNLOAD CHAT_ID FIX - ДЕПЛОЙ СКРИПТ
# ========================================
# Дата: 2024-12-29
# Фикс: chat_id=None в download-to-chat
# ========================================

set -e

SERVER="root@144.31.74.211"
PROJECT_PATH="/opt/iabarber.sheriff"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

echo "🚀 ===== DOWNLOAD CHAT_ID FIX ====="
echo "📅 Timestamp: $TIMESTAMP"
echo ""

# ========================================
# ШАГ 1: ПРОВЕРКА СИНТАКСИСА
# ========================================
echo "🔍 Шаг 1: Проверка синтаксиса..."
python -m py_compile web_app.py
if [ $? -eq 0 ]; then
    echo "✅ Backend синтаксис OK"
else
    echo "❌ ОШИБКА: Backend синтаксис не прошёл проверку!"
    exit 1
fi

cd frontend
npm run build > /dev/null 2>&1
if [ $? -eq 0 ]; then
    echo "✅ Frontend build OK"
else
    echo "❌ ОШИБКА: Frontend build failed!"
    exit 1
fi
cd ..
echo ""

# ========================================
# ШАГ 2: ЗАГРУЗКА НА СЕРВЕР
# ========================================
echo "📤 Шаг 2: Загрузка файлов на сервер..."
scp web_app.py $SERVER:/tmp/web_app.py.chat_id_fix

cd frontend
tar -czf dist.tgz -C dist .
scp dist.tgz $SERVER:/tmp/
cd ..

echo "✅ Файлы загружены"
echo ""

# ========================================
# ШАГ 3: ДЕПЛОЙ НА СЕРВЕРЕ
# ========================================
echo "🔧 Шаг 3: Деплой на сервере..."
ssh $SERVER << 'ENDSSH'
set -e

cd /opt/iabarber.sheriff

echo "📁 Создание бэкапов..."
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
cp web_app.py web_app.py.backup_$TIMESTAMP
cp -r frontend/dist frontend/dist.backup_$TIMESTAMP
echo "✅ Бэкапы созданы"

echo "🔄 Деплой backend..."
mv /tmp/web_app.py.chat_id_fix web_app.py
chown caddy:caddy web_app.py
chmod 640 web_app.py

echo "🔄 Деплой frontend..."
rm -rf frontend/dist/*
tar -xzf /tmp/dist.tgz -C frontend/dist/

echo "🔍 Проверка синтаксиса на сервере..."
python3 -m py_compile web_app.py
if [ $? -eq 0 ]; then
    echo "✅ Синтаксис OK на сервере"
else
    echo "❌ ОШИБКА: Синтаксис не прошёл проверку!"
    echo "🔄 Откат изменений..."
    cp web_app.py.backup_$TIMESTAMP web_app.py
    rm -rf frontend/dist
    mv frontend/dist.backup_$TIMESTAMP frontend/dist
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
# ШАГ 4: ПРОВЕРКА
# ========================================
echo "🔍 Шаг 4: Проверка..."
echo "Проверка API..."
curl -s -o /dev/null -w "HTTP Status: %{http_code}\n" https://sheriff24.ru/api/telegram/whoami

echo ""
echo "✅ ===== ДЕПЛОЙ ЗАВЕРШЁН ====="
echo ""
echo "📋 СЛЕДУЮЩИЕ ШАГИ:"
echo "1. Проверить логи: ssh $SERVER 'journalctl -u barberai.service -f | grep download-to-chat'"
echo "2. Открыть Telegram Mini App"
echo "3. Сгенерировать стрижку"
echo "4. Нажать 'Скачать'"
echo "5. Проверить что файл пришёл в чат (НЕ chat_id=None!)"
echo ""
echo "🔄 ОТКАТ (если нужно):"
echo "   ssh $SERVER 'cd $PROJECT_PATH && cp web_app.py.backup_$TIMESTAMP web_app.py && rm -rf frontend/dist && mv frontend/dist.backup_$TIMESTAMP frontend/dist && systemctl restart barberai.service'"
echo ""
