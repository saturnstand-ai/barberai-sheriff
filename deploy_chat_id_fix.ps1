# ========================================
# DOWNLOAD CHAT_ID FIX - ДЕПЛОЙ СКРИПТ
# ========================================
# Дата: 2024-12-29
# Фикс: chat_id=None в download-to-chat
# ========================================

$ErrorActionPreference = "Stop"

$SERVER = "root@144.31.74.211"
$PROJECT_PATH = "/opt/iabarber.sheriff"
$TIMESTAMP = Get-Date -Format "yyyyMMdd_HHmmss"

Write-Host "🚀 ===== DOWNLOAD CHAT_ID FIX =====" -ForegroundColor Cyan
Write-Host "📅 Timestamp: $TIMESTAMP" -ForegroundColor Gray
Write-Host ""

# ========================================
# ШАГ 1: ПРОВЕРКА СИНТАКСИСА
# ========================================
Write-Host "🔍 Шаг 1: Проверка синтаксиса..." -ForegroundColor Yellow
python -m py_compile web_app.py
if ($LASTEXITCODE -eq 0) {
    Write-Host "✅ Backend синтаксис OK" -ForegroundColor Green
} else {
    Write-Host "❌ ОШИБКА: Backend синтаксис не прошёл проверку!" -ForegroundColor Red
    exit 1
}

Set-Location frontend
npm run build | Out-Null
if ($LASTEXITCODE -eq 0) {
    Write-Host "✅ Frontend build OK" -ForegroundColor Green
} else {
    Write-Host "❌ ОШИБКА: Frontend build failed!" -ForegroundColor Red
    Set-Location ..
    exit 1
}
Set-Location ..
Write-Host ""

# ========================================
# ШАГ 2: ЗАГРУЗКА НА СЕРВЕР
# ========================================
Write-Host "📤 Шаг 2: Загрузка файлов на сервер..." -ForegroundColor Yellow
scp web_app.py "${SERVER}:/tmp/web_app.py.chat_id_fix"

Set-Location frontend
tar -czf dist.tgz -C dist .
scp dist.tgz "${SERVER}:/tmp/"
Set-Location ..

Write-Host "✅ Файлы загружены" -ForegroundColor Green
Write-Host ""

# ========================================
# ШАГ 3: ДЕПЛОЙ НА СЕРВЕРЕ
# ========================================
Write-Host "🔧 Шаг 3: Деплой на сервере..." -ForegroundColor Yellow

$deployScript = @'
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
'@

ssh $SERVER $deployScript

if ($LASTEXITCODE -eq 0) {
    Write-Host ""
    Write-Host "✅ ДЕПЛОЙ УСПЕШНО ЗАВЕРШЁН!" -ForegroundColor Green
} else {
    Write-Host ""
    Write-Host "❌ ОШИБКА ПРИ ДЕПЛОЕ!" -ForegroundColor Red
    exit 1
}
Write-Host ""

# ========================================
# ШАГ 4: ПРОВЕРКА
# ========================================
Write-Host "🔍 Шаг 4: Проверка..." -ForegroundColor Yellow
Write-Host "Проверка API..." -ForegroundColor Gray

try {
    $response = Invoke-WebRequest -Uri "https://sheriff24.ru/api/telegram/whoami" -Method GET -UseBasicParsing
    Write-Host "HTTP Status: $($response.StatusCode)" -ForegroundColor Green
} catch {
    Write-Host "HTTP Status: $($_.Exception.Response.StatusCode.value__)" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "✅ ===== ДЕПЛОЙ ЗАВЕРШЁН =====" -ForegroundColor Cyan
Write-Host ""
Write-Host "📋 СЛЕДУЮЩИЕ ШАГИ:" -ForegroundColor Yellow
Write-Host "1. Проверить логи: ssh $SERVER 'journalctl -u barberai.service -f | grep download-to-chat'"
Write-Host "2. Открыть Telegram Mini App"
Write-Host "3. Сгенерировать стрижку"
Write-Host "4. Нажать 'Скачать'"
Write-Host "5. Проверить что файл пришёл в чат (НЕ chat_id=None!)"
Write-Host ""
Write-Host "🔄 ОТКАТ (если нужно):" -ForegroundColor Yellow
Write-Host "   ssh $SERVER 'cd $PROJECT_PATH && cp web_app.py.backup_$TIMESTAMP web_app.py && rm -rf frontend/dist && mv frontend/dist.backup_$TIMESTAMP frontend/dist && systemctl restart barberai.service'"
Write-Host ""
