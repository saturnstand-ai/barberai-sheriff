#!/bin/bash
# ========================================
# WEBHOOK FIX - ДЕПЛОЙ СКРИПТ
# ========================================
# Дата: 2024-12-29
# Фикс: Telegram бот молчит на /start (404)
# ========================================

set -e

SERVER="root@144.31.74.211"
PROJECT_PATH="/opt/iabarber.sheriff"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

echo "🚀 ===== WEBHOOK FIX ====="
echo "📅 Timestamp: $TIMESTAMP"
echo ""

# ========================================
# ШАГ 1: ПРОВЕРКА СИНТАКСИСА
# ========================================
echo "🔍 Шаг 1: Проверка синтаксиса..."
python -m py_compile config.py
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
echo "📤 Шаг 2: Загрузка файлов на сервер..."
scp config.py $SERVER:/tmp/config.py.webhook_fix
scp web_app.py $SERVER:/tmp/web_app.py.webhook_fix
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
cp config.py config.py.backup_$TIMESTAMP
cp web_app.py web_app.py.backup_$TIMESTAMP
echo "✅ Бэкапы созданы"

echo "🔄 Деплой файлов..."
mv /tmp/config.py.webhook_fix config.py
mv /tmp/web_app.py.webhook_fix web_app.py
chown caddy:caddy config.py web_app.py
chmod 640 config.py web_app.py

echo "🔍 Проверка синтаксиса на сервере..."
python3 -m py_compile config.py
python3 -m py_compile web_app.py
if [ $? -eq 0 ]; then
    echo "✅ Синтаксис OK на сервере"
else
    echo "❌ ОШИБКА: Синтаксис не прошёл проверку!"
    echo "🔄 Откат изменений..."
    cp config.py.backup_$TIMESTAMP config.py
    cp web_app.py.backup_$TIMESTAMP web_app.py
    exit 1
fi

echo ""
echo "⚠️  ВАЖНО: Нужно добавить TELEGRAM_WEBHOOK_SECRET в .env"
echo ""
echo "Извлекаем секрет из webhook URL..."
source .venv/bin/activate
python3 << 'EOF'
import os
from dotenv import load_dotenv
load_dotenv()
token = os.getenv("TELEGRAM_TOKEN")
if token:
    import requests
    try:
        r = requests.get(f"https://api.telegram.org/bot{token}/getWebhookInfo", timeout=10)
        info = r.json()
        webhook_url = info.get("result", {}).get("url", "")
        if webhook_url:
            secret = webhook_url.split("/")[-1]
            print(f"\n✅ Webhook URL: {webhook_url}")
            print(f"✅ Secret: {secret}")
            print(f"\nДобавьте в .env:")
            print(f"TELEGRAM_WEBHOOK_SECRET={secret}")
        else:
            print("\n⚠️  Webhook URL не установлен")
    except Exception as e:
        print(f"\n❌ Ошибка получения webhook info: {e}")
else:
    print("\n❌ TELEGRAM_TOKEN не найден в .env")
EOF

echo ""
echo "Проверяем наличие TELEGRAM_WEBHOOK_SECRET в .env..."
if grep -q "TELEGRAM_WEBHOOK_SECRET" .env; then
    echo "✅ TELEGRAM_WEBHOOK_SECRET уже есть в .env"
else
    echo "⚠️  TELEGRAM_WEBHOOK_SECRET отсутствует в .env"
    echo "Добавьте вручную: nano .env"
    echo "Или выполните команду выше"
fi

echo ""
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
echo "🔍 Шаг 4: Проверка webhook endpoint..."
echo ""
echo "⚠️  Для проверки нужен TELEGRAM_WEBHOOK_SECRET"
echo "Выполните на сервере:"
echo ""
echo "  SECRET=\$(grep TELEGRAM_WEBHOOK_SECRET .env | cut -d'=' -f2)"
echo "  curl -X POST https://sheriff24.ru/api/telegram/webhook/\$SECRET \\"
echo "    -H 'Content-Type: application/json' \\"
echo "    -d '{\"update_id\":1,\"message\":{\"message_id\":1,\"from\":{\"id\":123},\"chat\":{\"id\":123},\"text\":\"/start\"}}'"
echo ""
echo "Ожидается: {\"ok\":true}"
echo ""

echo "✅ ===== ДЕПЛОЙ ЗАВЕРШЁН ====="
echo ""
echo "📋 СЛЕДУЮЩИЕ ШАГИ:"
echo "1. Убедиться что TELEGRAM_WEBHOOK_SECRET добавлен в .env"
echo "2. Проверить логи: journalctl -u barberai.service -f | grep webhook"
echo "3. Отправить /start боту в Telegram"
echo "4. Проверить что бот отвечает с inline кнопкой"
echo ""
