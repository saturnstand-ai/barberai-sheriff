# Nginx Security Hardening для sheriff24.ru

## Задача
Защитить nginx vhost от сканеров и ботов, блокируя доступ к:
- Скрытым файлам (.env, .git, .htaccess)
- Debug endpoints (/_profiler, /_wdt, /app_dev.php)
- CMS админки (wp-admin, wp-login.php, phpmyadmin)
- Vendor директории (/vendor, /node_modules)

---

## Шаг 1: Найти конфиг nginx для sheriff24.ru

```bash
# Подключиться к серверу
ssh root@144.31.74.211

# Найти конфиг с sheriff24.ru
grep -r "server_name.*sheriff24.ru" /etc/nginx/ 2>/dev/null
grep -r "server_name.*sheriff24.ru" /etc/caddy/ 2>/dev/null

# Или проверить стандартные места
ls -la /etc/nginx/sites-enabled/
ls -la /etc/nginx/conf.d/
ls -la /etc/caddy/
```

**Примечание**: Проект использует Caddy (не nginx). Конфиг в `/etc/caddy/Caddyfile`

---

## Шаг 2: Добавить security блоки в Caddyfile

### Для Caddy (текущая конфигурация)

```bash
# Создать бэкап
sudo cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.bak_$(date +%Y%m%d_%H%M%S)

# Редактировать конфиг
sudo nano /etc/caddy/Caddyfile
```

**Добавить внутри блока `sheriff24.ru { ... }`:**

```caddy
sheriff24.ru {
    # Автоматический HTTPS (Let's Encrypt)
    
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
    
    # Block CMS admin paths (WordPress, phpMyAdmin)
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
        path /xmlrpc.php* /wp-cron.php* /wp-config.php* /.well-known/security.txt
    }
    respond @exploits 404
    
    # === END SECURITY ===
    
    # Статика (фронтенд)
    root * /opt/iabarber.sheriff/frontend/dist
    file_server
    
    # API reverse proxy на backend
    handle /api/* {
        reverse_proxy localhost:8001 {
            transport http {
                read_timeout 180s
                write_timeout 180s
            }
        }
    }
    
    # Health check
    handle /health {
        reverse_proxy localhost:8001
    }
    
    # SPA fallback (для React Router)
    try_files {path} /index.html
    
    # Логи
    log {
        output file /var/log/caddy/sheriff24.log
    }
}
```

### Для Nginx (если используется)

Если проект использует nginx вместо Caddy:

```bash
# Найти конфиг
sudo nano /etc/nginx/sites-enabled/sheriff24.ru
# или
sudo nano /etc/nginx/conf.d/sheriff24.ru.conf
```

**Добавить внутри блока `server { ... }`:**

```nginx
server {
    listen 80;
    server_name sheriff24.ru;
    
    # === SECURITY: Block scanner paths ===
    
    # Block hidden files (.env, .git, .htaccess)
    location ~ /\. {
        deny all;
        return 404;
    }
    
    # Block debug/dev endpoints
    location ~ ^/(app_dev\.php|_profiler|_wdt|debug) {
        deny all;
        return 404;
    }
    
    # Block CMS admin paths
    location ~ ^/(wp-admin|wp-login\.php|phpmyadmin|pma|admin\.php) {
        deny all;
        return 404;
    }
    
    # Block vendor/node_modules
    location ~ ^/(vendor|node_modules|composer\.(json|lock)|package(-lock)?\.json) {
        deny all;
        return 404;
    }
    
    # Block common exploit paths
    location ~ ^/(xmlrpc\.php|wp-cron\.php|wp-config\.php) {
        deny all;
        return 404;
    }
    
    # === END SECURITY ===
    
    # ... остальная конфигурация ...
}
```

---

## Шаг 3: Проверить и применить конфигурацию

### Для Caddy:

```bash
# Проверить синтаксис
sudo caddy validate --config /etc/caddy/Caddyfile

# Если OK, применить изменения
sudo systemctl reload caddy

# Проверить статус
sudo systemctl status caddy
```

### Для Nginx:

```bash
# Проверить синтаксис
sudo nginx -t

# Если OK, применить изменения
sudo systemctl reload nginx

# Проверить статус
sudo systemctl status nginx
```

---

## Шаг 4: Проверка работоспособности

### Проверка легитимных путей (должны работать):

```bash
# Главная страница
curl -I https://sheriff24.ru/
# Ожидается: HTTP/2 200

# API health check
curl -I https://sheriff24.ru/health
# Ожидается: HTTP/2 200

# API стилей
curl -I https://sheriff24.ru/api/styles
# Ожидается: HTTP/2 200

# Статика (CSS)
curl -I https://sheriff24.ru/assets/index-*.css
# Ожидается: HTTP/2 200

# Статика (JS)
curl -I https://sheriff24.ru/assets/index-*.js
# Ожидается: HTTP/2 200
```

### Проверка заблокированных путей (должны быть 404):

```bash
# Скрытые файлы
curl -I https://sheriff24.ru/.env
# Ожидается: HTTP/2 404

curl -I https://sheriff24.ru/.git/config
# Ожидается: HTTP/2 404

curl -I https://sheriff24.ru/.htaccess
# Ожидается: HTTP/2 404

# Debug endpoints
curl -I https://sheriff24.ru/app_dev.php
# Ожидается: HTTP/2 404

curl -I https://sheriff24.ru/_profiler
# Ожидается: HTTP/2 404

curl -I https://sheriff24.ru/_wdt
# Ожидается: HTTP/2 404

# CMS admin
curl -I https://sheriff24.ru/wp-admin
# Ожидается: HTTP/2 404

curl -I https://sheriff24.ru/wp-login.php
# Ожидается: HTTP/2 404

curl -I https://sheriff24.ru/phpmyadmin
# Ожидается: HTTP/2 404

# Vendor
curl -I https://sheriff24.ru/vendor/autoload.php
# Ожидается: HTTP/2 404

curl -I https://sheriff24.ru/node_modules/
# Ожидается: HTTP/2 404

curl -I https://sheriff24.ru/composer.json
# Ожидается: HTTP/2 404

# Exploits
curl -I https://sheriff24.ru/xmlrpc.php
# Ожидается: HTTP/2 404

curl -I https://sheriff24.ru/wp-config.php
# Ожидается: HTTP/2 404
```

---

## Шаг 5: Мониторинг логов

### Caddy:

```bash
# Смотреть логи в реальном времени
sudo tail -f /var/log/caddy/sheriff24.log

# Искать попытки доступа к заблокированным путям
sudo grep -E "(\.env|\.git|wp-admin|phpmyadmin|_profiler)" /var/log/caddy/sheriff24.log
```

### Nginx:

```bash
# Access log
sudo tail -f /var/log/nginx/access.log

# Error log
sudo tail -f /var/log/nginx/error.log

# Искать попытки доступа к заблокированным путям
sudo grep -E "(\.env|\.git|wp-admin|phpmyadmin|_profiler)" /var/log/nginx/access.log
```

---

## Откат (если что-то пошло не так)

### Caddy:

```bash
# Восстановить бэкап
sudo cp /etc/caddy/Caddyfile.bak_YYYYMMDD_HHMMSS /etc/caddy/Caddyfile

# Перезагрузить
sudo systemctl reload caddy
```

### Nginx:

```bash
# Восстановить бэкап
sudo cp /etc/nginx/sites-enabled/sheriff24.ru.bak /etc/nginx/sites-enabled/sheriff24.ru

# Перезагрузить
sudo systemctl reload nginx
```

---

## Дополнительные меры безопасности (опционально)

### 1. Rate Limiting (Caddy)

```caddy
sheriff24.ru {
    # Rate limit для API
    @api {
        path /api/*
    }
    rate_limit @api {
        zone api_limit
        key {remote_host}
        events 100
        window 1m
    }
}
```

### 2. Security Headers (Caddy)

```caddy
sheriff24.ru {
    header {
        # Prevent clickjacking
        X-Frame-Options "SAMEORIGIN"
        
        # Prevent MIME sniffing
        X-Content-Type-Options "nosniff"
        
        # XSS Protection
        X-XSS-Protection "1; mode=block"
        
        # Referrer Policy
        Referrer-Policy "strict-origin-when-cross-origin"
        
        # Remove server header
        -Server
    }
}
```

### 3. Fail2ban (для блокировки IP после множественных попыток)

```bash
# Установить fail2ban
sudo apt install fail2ban

# Создать jail для Caddy/Nginx
sudo nano /etc/fail2ban/jail.local
```

---

## Контрольный чеклист

- [ ] Найден конфиг для sheriff24.ru
- [ ] Создан бэкап конфига
- [ ] Добавлены security блоки
- [ ] Проверен синтаксис (caddy validate / nginx -t)
- [ ] Применены изменения (systemctl reload)
- [ ] Проверены легитимные пути (200 OK)
- [ ] Проверены заблокированные пути (404)
- [ ] Мониторинг логов настроен

---

## Важные заметки

1. **Проект использует Caddy**, не nginx
2. **Конфиг**: `/etc/caddy/Caddyfile`
3. **Бэкапы**: Всегда создавай перед изменениями
4. **Проверка**: `caddy validate` перед reload
5. **Логи**: `/var/log/caddy/sheriff24.log`
6. **Никаких секретов**: .env не трогаем, только блокируем доступ к нему

---

## Быстрые команды (копипаста)

```bash
# 1. Подключиться
ssh root@144.31.74.211

# 2. Бэкап
sudo cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.bak_$(date +%Y%m%d_%H%M%S)

# 3. Редактировать (добавить security блоки из инструкции выше)
sudo nano /etc/caddy/Caddyfile

# 4. Проверить
sudo caddy validate --config /etc/caddy/Caddyfile

# 5. Применить
sudo systemctl reload caddy

# 6. Проверить статус
sudo systemctl status caddy

# 7. Тесты
curl -I https://sheriff24.ru/
curl -I https://sheriff24.ru/.env
curl -I https://sheriff24.ru/wp-admin
curl -I https://sheriff24.ru/phpmyadmin
```
