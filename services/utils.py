"""
Утилиты и вспомогательные функции
"""
import time
from typing import Dict
from datetime import datetime


class RateLimiter:
    """Rate limiter для ограничения частоты запросов к AI"""
    
    def __init__(self, seconds: int = 30):
        self.seconds = seconds
        self.last_request: Dict[int, float] = {}
    
    def is_allowed(self, user_id: int) -> bool:
        """Проверка, можно ли выполнить запрос"""
        now = time.time()
        last = self.last_request.get(user_id, 0)
        
        if now - last >= self.seconds:
            return True
        return False
    
    def update(self, user_id: int) -> None:
        """Обновить время последнего запроса"""
        self.last_request[user_id] = time.time()
    
    def get_wait_time(self, user_id: int) -> int:
        """Получить оставшееся время ожидания в секундах"""
        now = time.time()
        last = self.last_request.get(user_id, 0)
        wait = self.seconds - (now - last)
        return max(0, int(wait))


def format_phone(phone: str) -> str:
    """Форматирование номера телефона"""
    digits = ''.join(filter(str.isdigit, phone))
    if len(digits) >= 10:
        return digits
    return phone


def validate_phone(phone: str) -> bool:
    """Простая валидация телефона"""
    digits = ''.join(filter(str.isdigit, phone))
    return len(digits) >= 10


def get_current_datetime() -> str:
    """Получить текущую дату и время в ISO формате"""
    return datetime.utcnow().isoformat()

