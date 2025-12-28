# Деплой исправления variant pipeline

## Что исправлено

### Backend (services/ai_images.py)
- ✅ Добавлены функции `normalize_variant_ru()`, `compute_prompt_hash()`, `build_variant_constraint_block()`
- ✅ Добавлен словарь `VARIANT_CONSTRAINTS` с constraint-блоками для вариантов
- ✅ ImportError исправлен - функции теперь экспортируются корректно

### Frontend (HairstyleStudio.tsx)
- ✅ Улучшен парсинг `variations` - поддержка разных разделителей (`/`, `|`, `,`)
- ✅ Блок "Вариант стрижки" показывается только если есть 2+ варианта
- ✅ Добавлен haptic feedback при выборе варианта
- ✅ Улучшен визуальный стиль выбранного варианта (shadow glow)

### API (web_app.py)
- ✅ Логирование variant уже присутствует
- ✅ Variant передаётся в `generate_hairstyle_single()` и `generate_hairstyle_dual_view()`

## Команды деплоя

### 1. Подготовка локально (уже выполнено)
```bash
# Сборка фронтенда
cd frontend
npm run build
cd ..

# Проверка синтаксиса Python
python -m py_compile services/ai_images.py web_app.py
```

### 2. Упаковка файлов
```bash
# Создать архив с изменениями
tar -czf variant_fix.tar.gz \
  services/ai_images.py \
  web_app.py \
  frontend/dist/

# Или через zip (для Windows)
# Создать zip с:
# - services/ai_images.py
# - web_app.py
# - frontend/dist/* (все файлы)
```

### 3. Загрузка на сервер
```bash
# Загрузить архив
scp variant_fix.tar.gz user@your-server:/tmp/

# Или отдельные файлы
scp services/ai_images.py user@your-server:/opt/iabarber.sheriff/services/
scp web_app.py user@your-server:/opt/iabarber.sheriff/
scp -r frontend/dist/* user@your-server:/opt/iabarber.sheriff/frontend/dist/
```

### 4. Распаковка и установка на сервере
```bash
# Подключиться к серверу
ssh user@your-server

# Перейти в директорию проекта
cd /opt/iabarber.sheriff

# Создать бэкап (на всякий случай)
cp services/ai_images.py services/ai_images.py.backup
cp web_app.py web_app.py.backup
cp -r frontend/dist frontend/dist.backup

# Распаковать архив (если использовали tar)
tar -xzf /tmp/variant_fix.tar.gz -C /opt/iabarber.sheriff/

# Или скопировать файлы вручную (если загружали отдельно)
# Файлы уже на месте после scp

# Проверить что файлы на месте
ls -lh services/ai_images.py web_app.py
ls -lh frontend/dist/index.html
```

### 5. Проверка импорта (на сервере)
```bash
# Активировать виртуальное окружение (если есть)
source .venv/bin/activate  # или путь к вашему venv

# Проверить импорт
python3 -c "from services.ai_images import normalize_variant_ru, compute_prompt_hash; print('✓ Import OK')"

# Должно вывести: ✓ Import OK
```

### 6. Перезапуск сервиса
```bash
# Перезапустить systemd сервис
sudo systemctl restart iabarber.service

# Проверить статус
sudo systemctl status iabarber.service

# Проверить логи (последние 50 строк)
sudo journalctl -u iabarber.service -n 50 --no-pager

# Следить за логами в реальном времени
sudo journalctl -u iabarber.service -f
```

### 7. Проверка работы API
```bash
# Проверить что сервис запустился
curl http://localhost:8001/health

# Проверить /api/styles
curl http://localhost:8001/api/styles

# Тестовый запрос с variant (нужно реальное фото)
curl -X POST "http://localhost:8001/api/hairstyle/try" \
  -F "photo=@/tmp/test_selfie.jpg" \
  -F "style_id=fade" \
  -F "variant=Короткие" \
  -v 2>&1 | grep -E "X-Variant-Applied|X-Prompt-Hash|HTTP/"

# Должно вернуть:
# HTTP/1.1 200 OK
# X-Variant-Applied: Короткие
# X-Prompt-Hash: abc12345
```

### 8. Проверка логов
```bash
# Проверить что variant логируется
sudo journalctl -u iabarber.service -n 100 --no-pager | grep "VariantApplied"

# Должно показать строки типа:
# VariantApplied style=fade variant='Короткие' norm='короткие' mode=preset user=123456
```

## Откат (если что-то пошло не так)

```bash
# Остановить сервис
sudo systemctl stop iabarber.service

# Восстановить бэкапы
cd /opt/iabarber.sheriff
cp services/ai_images.py.backup services/ai_images.py
cp web_app.py.backup web_app.py
cp -r frontend/dist.backup/* frontend/dist/

# Запустить сервис
sudo systemctl start iabarber.service

# Проверить статус
sudo systemctl status iabarber.service
```

## Проверка результата

### Ожидаемое поведение:
1. ✅ `/api/hairstyle/try` не возвращает 500 (ImportError исправлен)
2. ✅ В логах видно `VariantApplied` с выбранным вариантом
3. ✅ Разные варианты дают разные `X-Prompt-Hash` (можно проверить curl)
4. ✅ В UI блок "Вариант стрижки" показывается только если есть 2+ варианта
5. ✅ При смене стиля вариант сбрасывается на первый
6. ✅ При повторной генерации вариант сохраняется

### Тестирование в UI:
1. Открыть приложение в Telegram
2. Перейти в "Примерить стрижку"
3. Выбрать стиль с вариантами (например "Фейд" - "Низкий фейд / Средний / Высокий")
4. Убедиться что кнопки вариантов видны
5. Выбрать вариант (должен быть haptic feedback)
6. Загрузить фото и сгенерировать
7. Проверить что результат соответствует выбранному варианту

## Безопасность

- ❌ НЕ трогали .env, ключи, токены
- ❌ НЕ использовали разрушительные команды (rm -rf)
- ❌ НЕ меняли права доступа
- ✅ Создали бэкапы перед изменениями
- ✅ Можно откатить изменения в любой момент

## Контакты для поддержки

Если возникли проблемы:
1. Проверить логи: `sudo journalctl -u iabarber.service -n 100`
2. Проверить статус: `sudo systemctl status iabarber.service`
3. Откатить изменения (см. раздел "Откат")
