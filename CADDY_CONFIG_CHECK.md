# Caddy Configuration Check for Telegram Auth

## Проблема
Если 401 ошибка продолжается после деплоя, возможно Caddy не пропускает кастомные заголовки.

## Проверка конфига

### 1. Найти Caddyfile
```bash
ssh root@144.31.74.211
cat /etc/caddy/Caddyfile | grep -A 30 sheriff24.ru
```

### 2. Ожидаемая конфигурация

```caddy
sheriff24.ru {
    # Frontend (статика)
    root * /opt/iabarber.sheriff/frontend/dist
    file_server
    
    # API proxy
    handle /api/* {
        reverse_proxy localhost:8000 {
            # ВАЖНО: Caddy по умолчанию пропускает все заголовки
            # Но если есть header_up директивы, проверь что они не удаляют X-Telegram-InitData
        }
    }
    
    # Cache control для index.html (НЕ кешировать)
    header /index.html {
        Cache-Control "no-store, no-cache, must-revalidate"
        Pragma "no-cache"
        Expires "0"
    }
    
    # Cache control для assets (кешировать долго)
    header /assets/* {
        Cache-Control "public, max-age=31536000, immutable"
    }
    
    # CORS (если нужно)
    header {
        Access-Control-Allow-Origin "*"
        Access-Control-Allow-Methods "GET, POST, PUT, DELETE, OPTIONS"
        Access-Control-Allow-Headers "Content-Type, Authorization, X-Telegram-InitData"
    }
    
    # SPA fallback
    try_files {path} /index.html
}
```

### 3. Проблемные конфигурации

#### ❌ Удаление кастомных заголовков
```caddy
handle /api/* {
    reverse_proxy localhost:8000 {
        # ПЛОХО: удаляет все кастомные заголовки
        header_up -X-*
    }
}
```

#### ❌ Нет CORS для кастомных заголовков
```caddy
header {
    Access-Control-Allow-Headers "Content-Type, Authorization"
    # ПЛОХО: X-Telegram-InitData не разрешён
}
```

#### ❌ Кеширование index.html
```caddy
# ПЛОХО: index.html кешируется, новый фронт не загружается
header {
    Cache-Control "public, max-age=3600"
}
```

### 4. Исправление конфига

Если нужно добавить/исправить:

```bash
ssh root@144.31.74.211
nano /etc/caddy/Caddyfile

# После изменений:
caddy validate --config /etc/caddy/Caddyfile
systemctl reload caddy
systemctl status caddy
```

### 5. Проверка заголовков

#### Тест 1: Проверить что заголовки доходят до бэкенда
```bash
# На сервере, в логах FastAPI должно быть:
journalctl -u barberai.service -f --lines=50 | grep "X-Telegram-InitData"
```

#### Тест 2: Проверить CORS
```bash
curl -I https://sheriff24.ru/api/telegram/whoami \
  -H "Origin: https://sheriff24.ru" \
  -H "X-Telegram-InitData: test"
```

**Ожидаемые заголовки**:
```
Access-Control-Allow-Origin: *
Access-Control-Allow-Headers: ... X-Telegram-InitData ...
```

#### Тест 3: Проверить кеширование
```bash
curl -I https://sheriff24.ru/index.html
```

**Ожидаемые заголовки**:
```
Cache-Control: no-store, no-cache, must-revalidate
```

```bash
curl -I https://sheriff24.ru/assets/index-*.js
```

**Ожидаемые заголовки**:
```
Cache-Control: public, max-age=31536000, immutable
```

### 6. Минимальный рабочий конфиг

Если текущий конфиг сложный, вот минимальный рабочий вариант:

```caddy
sheriff24.ru {
    # Статика
    root * /opt/iabarber.sheriff/frontend/dist
    
    # API
    handle /api/* {
        reverse_proxy localhost:8000
    }
    
    # Не кешировать index.html
    header /index.html Cache-Control "no-store"
    
    # SPA fallback
    try_files {path} /index.html
    
    # Статика
    file_server
}
```

### 7. Проверка после изменений

```bash
# 1. Reload Caddy
systemctl reload caddy

# 2. Проверить статус
systemctl status caddy

# 3. Проверить логи
journalctl -u caddy -f --lines=20

# 4. Тест whoami
curl https://sheriff24.ru/api/telegram/whoami

# 5. Тест в Telegram
# - Открыть бота
# - Сгенерировать причёску
# - Нажать "В Telegram"
# - Проверить логи FastAPI
```

---

## Итог

Caddy по умолчанию **пропускает все заголовки**, поэтому проблема скорее всего НЕ в Caddy.

Но если 401 продолжается:
1. Проверь что `X-Telegram-InitData` есть в логах FastAPI
2. Если нет → проблема в фронтенде (axios interceptor)
3. Если есть но auth fails → проблема в `verify_init_data()` (подпись/время)

**Самый частый случай**: initData устарел (>24 часа), пользователь должен перезапустить Telegram.
