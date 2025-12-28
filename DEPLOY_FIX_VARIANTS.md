# Fix для /api/styles - добавление поля variants

## Проблема
`/api/styles` не возвращает поле `variants`, хотя в `data/styles.json` оно есть.

**Причина**: В `web_app.py` модель `Style` не содержала поле `variants`, поэтому Pydantic его отбрасывал.

## Решение
Добавлено поле `variants: Optional[List[str]] = None` в класс `Style` (строка 105).

## Команды деплоя

### На локальной машине (PowerShell):

```powershell
# 1. Загрузить исправленный web_app.py на сервер
scp c:\Users\MSI\Desktop\ai-barber-bot-sherif\web_app.py user@your-server:/tmp/web_app.py
```

### На сервере (SSH):

```bash
# 2. Создать бэкап текущего файла
sudo cp /opt/iabarber.sheriff/web_app.py /opt/iabarber.sheriff/web_app.py.bak_$(date +%Y%m%d_%H%M%S)

# 3. Скопировать новый файл
sudo cp /tmp/web_app.py /opt/iabarber.sheriff/web_app.py

# 4. Исправить владельца
sudo chown caddy:caddy /opt/iabarber.sheriff/web_app.py

# 5. Перезапустить сервис
sudo systemctl restart iabarber.service

# 6. Проверить статус
sudo systemctl status iabarber.service

# 7. Проверить, что variants появились
curl -s http://127.0.0.1:8001/api/styles | python3 -c "import sys,json; d=json.load(sys.stdin); print([(s['id'], s.get('variants')) for s in d['styles'] if s.get('variants')])"
```

## Ожидаемый результат проверки

```python
[('messy_style', ['Короткие волосы', 'Средние волосы', 'Длинные волосы']), 
 ('curtains', ['Короткие волосы', 'Средние волосы', 'Длинные волосы']), 
 ('fade', ['Низкий фейд', 'Средний фейд', 'Высокий фейд']), 
 ('taper', ['Низкий тейпер', 'Средний тейпер']), 
 ('crop', ['С чёлкой', 'Без чёлки', 'Прямая чёлка', 'Рваная чёлка']), 
 ('mullet', ['Классический', 'Современный'])]
```

## Изменения в коде

**Файл**: `web_app.py`, строки 100-105

**Было**:
```python
class Style(BaseModel):
    """Модель стиля причёски"""
    id: str
    title: str
    prompt_hint: str
```

**Стало**:
```python
class Style(BaseModel):
    """Модель стиля причёски"""
    id: str
    title: str
    prompt_hint: str
    variants: Optional[List[str]] = None
```

## Откат (если нужно)

```bash
# Восстановить из бэкапа
sudo cp /opt/iabarber.sheriff/web_app.py.bak_YYYYMMDD_HHMMSS /opt/iabarber.sheriff/web_app.py
sudo systemctl restart iabarber.service
```

## Примечания

- Импорты `Optional` и `List` уже есть в строке 12: `from typing import Optional, List, Dict, Literal`
- Обработчик `/api/styles` (строка 276) использует `Style(**style)`, что автоматически передаёт все поля из JSON
- Никаких других изменений не требуется
- .env файл не затрагивается
