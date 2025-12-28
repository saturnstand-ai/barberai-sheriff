#!/bin/bash
# Быстрая защита Caddy для sheriff24.ru от сканеров
# НЕ ЗАПУСКАЙ СКРИПТ ЦЕЛИКОМ! Выполняй команды по шагам.

set -e

echo "=== Защита sheriff24.ru от сканеров ==="
echo ""
echo "ВАЖНО: Выполняй команды по шагам, не запускай скрипт целиком!"
echo ""

# Шаг 1: Бэкап
echo "Шаг 1: Создание бэкапа..."
sudo cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.bak_$(date +%Y%m%d_%H%M%S)
echo "✓ Бэкап создан"
echo ""

# Шаг 2: Показать текущий конфиг
echo "Шаг 2: Текущий конфиг:"
sudo cat /etc/caddy/Caddyfile
echo ""

# Шаг 3: Инструкция по редактированию
cat << 'EOF'
Шаг 3: Добавь в Caddyfile внутри блока sheriff24.ru { ... }:

    # === SECURITY: Block scanner paths ===
    
    # Block hidden files (.env, .git, .htaccess)
    @hidden {
        path /.env* /.git* /.htaccess* /.DS_Store
    }
    respond @hidden 404
    
    # Block debug/dev endpoints
    @debug {
        path /app_dev.php* /_profiler* /_wdt* /debug*
    }
    respond @debug 404
    
    # Block CMS admin paths
    @cms {
        path /wp-admin* /wp-login.php* /phpmyadmin* /pma* /admin.php*
    }
    respond @cms 404
    
    # Block vendor/node_modules
    @vendor {
        path /vendor* /node_modules* /composer.json* /composer.lock* /package.json* /package-lock.json*
    }
    respond @vendor 404
    
    # Block common exploit paths
    @exploits {
        path /xmlrpc.php* /wp-cron.php* /wp-config.php*
    }
    respond @exploits 404
    
    # === END SECURITY ===

Команда для редактирования:
sudo nano /etc/caddy/Caddyfile

EOF

read -p "Нажми Enter после редактирования..."

# Шаг 4: Проверка синтаксиса
echo ""
echo "Шаг 4: Проверка синтаксиса..."
sudo caddy validate --config /etc/caddy/Caddyfile
echo "✓ Синтаксис корректен"
echo ""

# Шаг 5: Применение
echo "Шаг 5: Применение изменений..."
sudo systemctl reload caddy
echo "✓ Caddy перезагружен"
echo ""

# Шаг 6: Проверка статуса
echo "Шаг 6: Проверка статуса..."
sudo systemctl status caddy --no-pager
echo ""

# Шаг 7: Тесты
echo "Шаг 7: Тестирование..."
echo ""

echo "Легитимные пути (должны быть 200):"
curl -I https://sheriff24.ru/ 2>&1 | head -1
curl -I https://sheriff24.ru/health 2>&1 | head -1
curl -I https://sheriff24.ru/api/styles 2>&1 | head -1
echo ""

echo "Заблокированные пути (должны быть 404):"
curl -I https://sheriff24.ru/.env 2>&1 | head -1
curl -I https://sheriff24.ru/.git/config 2>&1 | head -1
curl -I https://sheriff24.ru/wp-admin 2>&1 | head -1
curl -I https://sheriff24.ru/phpmyadmin 2>&1 | head -1
curl -I https://sheriff24.ru/_profiler 2>&1 | head -1
curl -I https://sheriff24.ru/vendor/autoload.php 2>&1 | head -1
echo ""

echo "=== Готово! ==="
echo ""
echo "Мониторинг логов:"
echo "sudo tail -f /var/log/caddy/sheriff24.log"
echo ""
echo "Откат (если нужно):"
echo "sudo cp /etc/caddy/Caddyfile.bak_YYYYMMDD_HHMMSS /etc/caddy/Caddyfile"
echo "sudo systemctl reload caddy"
