# ========================================
# КРИТИЧНЫЕ PROD-ФИКСЫ - ДЕПЛОЙ СКРИПТ
# ========================================
# Дата: 2024-12-29
# Фиксы: Request import + bot instance
# ========================================

$ErrorActionPreference = "Stop"

$SERVER = "root@144.31.74.211"
$PROJECT_PATH = "/opt/iabarber.sheriff"
$TIMESTAMP = Get-Date -Format "yyyyMMdd_HHmmss"

Write-Host "🚀 ===== КРИТИЧНЫЕ PROD-ФИКСЫ =====" -ForegroundColor Cyan
Write-Host "📅 Timestamp: $TIMESTAMP" -ForegroundColor Gray
Write-Host ""

# ========================================
# ШАГ 1: ПРОВЕРКА СИНТАКСИСА (ЛОКАЛЬНО)
# ========================================
Write-Host "🔍 Шаг 1: Проверка синтаксиса локально..." -ForegroundColor Yellow
python -m py_compile web_app.py
if ($LASTEXITCODE -eq 0) {
    Write-Host "✅ Синтаксис OK" -ForegroundColor Green
} else {
    Write-Host "❌ ОШИБКА: Синтаксис не прошёл проверку!" -ForegroundColor Red
    exit 1
}
Write-Host ""

# ========================================
# ШАГ 2: ЗАГРУЗКА НА СЕРВЕР
# ========================================
Write-Host "📤 Шаг 2: Загрузка файла на сервер..." -ForegroundColor Yellow
scp web_app.py "${SERVER}:/tmp/web_app.py.critical_fix"
if ($LASTEXITCODE -eq 0) {
    Write-Host "✅ Файл загружен" -ForegroundColor Green
} else {
    Write-Host "❌ ОШИБКА: Не удалось загрузить файл!" -ForegroundColor Red
    exit 1
}
Write-Host ""

# ========================================
# ШАГ 3: ДЕПЛОЙ НА СЕРВЕРЕ
# ========================================
Write-Host "🔧 Шаг 3: Деплой на сервере..." -ForegroundColor Yellow

$deployScript = @'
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
# ШАГ 4: ПРОВЕРКА API
# ========================================
Write-Host "🔍 Шаг 4: Проверка API..." -ForegroundColor Yellow
Write-Host "Проверка /api/telegram/whoami..." -ForegroundColor Gray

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
Write-Host "1. Проверить логи: ssh $SERVER 'journalctl -u barberai.service -n 50 --no-pager'"
Write-Host "2. Проверить whoami: curl https://sheriff24.ru/api/telegram/whoami"
Write-Host "3. Протестировать download-to-chat из Telegram Mini App"
Write-Host ""
Write-Host "🔄 ОТКАТ (если нужно):" -ForegroundColor Yellow
Write-Host "   ssh $SERVER 'cd $PROJECT_PATH && cp web_app.py.backup_$TIMESTAMP web_app.py && systemctl restart barberai.service'"
Write-Host ""
