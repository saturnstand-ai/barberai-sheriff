# Nginx/Caddy Configuration Fix для sheriff24.ru

## Проблема
Проект использует **Caddy** (не nginx), но нужно проверить конфигурацию веб-сервера.

---

## A) Проверка Caddy конфигурации

### 1. Найти и проверить Caddyfile

```bash
ssh root@144.31.74.211

# Создать бэкап
cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.backup_$(date +%Y%m%d_%H%M%S)

# Просмотреть текущий конфиг
cat /etc/caddy/Caddyfile
```

### 2. Ожидаемая конфигурация

```caddy
sheriff24.ru {
    # Root для статики
    root * /opt/iabarber.sheriff/frontend/dist
    
    # API proxy на FastAPI (uvicorn на 127.0.0.1:8000)
    handle /api/* {
        reverse_proxy 127.0.0.1:8000 {
            # Caddy по умолчанию пропускает все заголовки
            # НЕ должно быть header_up -X-* (это удалит X-Telegram-InitData)
        }
    }
    
    # Cache control для index.html (НЕ кешировать)
    header / {
        Cache-Control "no-store, no-cache, must-revalidate"
    }
    
    header /index.html {
        Cache-Control "no-store, no-cache, must-revalidate"
    }
    
    # Cache control для assets (кешировать долго)
    header /assets/* {
        Cache-Control "public, max-age=31536000, immutable"
    }
    
    # SPA fallback
    try_files {path} /index.html
    
    # File server
    file_server
}
```

### 3. Проверить и применить

```bash
# Проверить синтаксис
caddy validate --config /etc/caddy/Caddyfile

# Если OK, применить
systemctl reload caddy

# Проверить статус
systemctl status caddy

# Проверить логи
journalctl -u caddy -f --lines=20
```

---

## B) Если используется Nginx (альтернатива)

### 1. Найти конфиг

```bash
# Поиск конфига
ls -la /etc/nginx/sites-enabled/
grep -r "sheriff24.ru" /etc/nginx/

# Создать бэкап
cp /etc/nginx/sites-enabled/sheriff24.ru /etc/nginx/sites-enabled/sheriff24.ru.backup_$(date +%Y%m%d_%H%M%S)
```

### 2. Проверить конфигурацию

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name sheriff24.ru www.sheriff24.ru;
    
    # Redirect to HTTPS
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name sheriff24.ru www.sheriff24.ru;
    
    # SSL certificates
    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;
    
    # Root для статики
    root /opt/iabarber.sheriff/frontend/dist;
    index index.html;
    
    # Cache control для index.html (НЕ кешировать)
    location = / {
        try_files /index.html =404;
        add_header Cache-Control "no-store, no-cache, must-revalidate";
    }
    
    location = /index.html {
        add_header Cache-Control "no-store, no-cache, must-revalidate";
    }
    
    # Cache control для assets (кешировать долго)
    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
    }
    
    # API proxy на FastAPI
    location /api/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        
        # ВАЖНО: НЕ должно быть proxy_pass_request_headers off;
        # Это удалит все заголовки включая X-Telegram-InitData
        
        # Передать заголовки
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        # Таймауты для долгих запросов (генерация изображений)
        proxy_connect_timeout 180s;
        proxy_send_timeout 180s;
        proxy_read_timeout 180s;
    }
    
    # SPA fallback
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

### 3. Проверить и применить

```bash
# Проверить синтаксис
nginx -t

# Если OK, применить
systemctl reload nginx

# Проверить статус
systemctl status nginx

# Проверить логи
tail -f /var/log/nginx/error.log
tail -f /var/log/nginx/access.log
```

---

## C) Проверка что заголовки доходят до backend

### Тест 1: Проверить через curl

```bash
# Тест с кастомным заголовком
curl -X POST https://sheriff24.ru/api/telegram/whoami \
  -H "X-Telegram-InitData: test_data_12345" \
  -v

# Должен вернуть JSON с has_init_data: true
```

### Тест 2: Проверить логи FastAPI

```bash
# Мониторинг логов
journalctl -u barberai.service -f --lines=50 | grep "X-Telegram-InitData"

# Должно быть:
# [send-to-telegram] Headers: X-Telegram-InitData=present
```

### Тест 3: Проверить в Telegram WebApp

```javascript
// В DevTools console внутри Telegram
console.log('initData:', window.Telegram?.WebApp?.initData);
console.log('initData length:', window.Telegram?.WebApp?.initData?.length);

// Должно вывести длинную строку (>100 символов)
```

---

## D) Диагностика проблем

### Проблема 1: X-Telegram-InitData не доходит до backend

**Симптомы**: В логах `X-Telegram-InitData=MISSING`

**Причины**:
1. Caddy/Nginx удаляет заголовок (проверь `header_up -X-*` или `proxy_pass_request_headers off`)
2. Frontend не отправляет заголовок (проверь axios interceptor)
3. CORS блокирует заголовок (добавь в `Access-Control-Allow-Headers`)

**Решение**:
```caddy
# В Caddyfile, внутри handle /api/*
reverse_proxy 127.0.0.1:8000 {
    # НЕ должно быть:
    # header_up -X-*
    
    # Caddy по умолчанию пропускает все заголовки
}
```

### Проблема 2: initData приходит но telegram_user is None

**Симптомы**: В логах `X-Telegram-InitData=present` но `telegram_user is None`

**Причины**:
1. Подпись initData невалидна (TELEGRAM_TOKEN не совпадает)
2. initData устарел (auth_date > 24 часа)
3. Формат initData некорректный

**Решение**: Смотри детальные логи в `[send-to-telegram]` блоке

### Проблема 3: Cache не обновляется

**Симптомы**: После деплоя фронта пользователи видят старую версию

**Причины**:
1. index.html кешируется браузером
2. Telegram WebView кешируется

**Решение**:
```caddy
# Для index.html
header /index.html {
    Cache-Control "no-store, no-cache, must-revalidate"
}

# Для assets
header /assets/* {
    Cache-Control "public, max-age=31536000, immutable"
}
```

И обновить APP_VERSION в config.py

---

## Итоговый чек-лист

- [ ] Caddy/Nginx конфиг проверен
- [ ] Нет `proxy_pass_request_headers off` или `header_up -X-*`
- [ ] Cache control настроен (index.html no-store, assets immutable)
- [ ] Конфиг валидируется без ошибок
- [ ] Сервис перезагружен
- [ ] Логи показывают что X-Telegram-InitData доходит до backend
- [ ] APP_VERSION обновлён для cache bust
