"""
Тестовый скрипт для проверки отправки заявок на обучение в Telegram.
Использует конфигурацию из config.py, не читает .env напрямую.
"""
import sys
import os
import requests

# Добавляем корневую директорию в путь
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from config import config

def mask_secret(value: str, show_chars: int = 6) -> str:
    """Маскирует секретное значение для логов"""
    if not value or len(value) <= show_chars:
        return "***"
    return value[:show_chars] + "***"

def test_send_training_application():
    """Отправляет тестовую заявку в Telegram"""
    
    # Проверяем конфигурацию
    if not config.TELEGRAM_TOKEN:
        print("ERROR: TELEGRAM_TOKEN не настроен в .env")
        return False
    
    if not config.TRAINING_TG_CHAT_ID:
        print("ERROR: TRAINING_TG_CHAT_ID не настроен в .env")
        return False
    
    token_masked = mask_secret(config.TELEGRAM_TOKEN)
    chat_id_masked = mask_secret(str(config.TRAINING_TG_CHAT_ID))
    
    print(f"INFO: Используем token={token_masked}, chat_id={chat_id_masked}")
    
    # Обрабатываем chat_id
    chat_id_raw = config.TRAINING_TG_CHAT_ID
    try:
        chat_id_str = str(chat_id_raw).strip()
        # Пытаемся преобразовать в число, если это возможно (включая отрицательные числа)
        if chat_id_str.lstrip('-').isdigit():
            chat_id = int(chat_id_str)
        else:
            # Оставляем как строку
            chat_id = chat_id_str
    except (ValueError, AttributeError, TypeError):
        chat_id = str(chat_id_raw).strip() if chat_id_raw else ""
    
    # Формируем тестовое сообщение
    text = (
        "ТЕСТОВАЯ ЗАЯВКА ОБУЧЕНИЕ SHERIFF\n\n"
        "Имя: Тест Тестович\n"
        "Телефон: +79990000000\n"
        "Источник: test_script"
    )
    
    # URL для отправки сообщения
    telegram_api_url = f"https://api.telegram.org/bot{config.TELEGRAM_TOKEN}/sendMessage"
    
    # Параметры запроса
    # Не передаем parse_mode, чтобы отправить обычный текст
    payload = {
        "chat_id": chat_id,
        "text": text
    }
    
    print(f"INFO: Отправляем запрос в Telegram API...")
    print(f"INFO: chat_id (тип): {type(chat_id).__name__}, значение: {chat_id_masked}")
    
    try:
        response = requests.post(telegram_api_url, json=payload, timeout=10.0)
        status_code = response.status_code
        
        print(f"INFO: status_code = {status_code}")
        
        result = response.json()
        ok = result.get("ok", False)
        print(f"INFO: ok = {ok}")
        
        if not ok:
            description = result.get("description", "Unknown error")
            error_code = result.get("error_code", None)
            print(f"ERROR: description = {description}")
            if error_code:
                print(f"ERROR: error_code = {error_code}")
            return False
        
        # Успех
        message_id = result.get("result", {}).get("message_id", None)
        if message_id:
            print(f"INFO: Сообщение успешно отправлено, message_id = {message_id}")
        else:
            print(f"INFO: Сообщение успешно отправлено")
        
        return True
        
    except requests.exceptions.Timeout:
        print("ERROR: Timeout при отправке запроса в Telegram")
        return False
    except requests.exceptions.RequestException as e:
        print(f"ERROR: Ошибка при отправке запроса: {e}")
        return False
    except Exception as e:
        print(f"ERROR: Неожиданная ошибка: {e}")
        return False

if __name__ == "__main__":
    success = test_send_training_application()
    sys.exit(0 if success else 1)

