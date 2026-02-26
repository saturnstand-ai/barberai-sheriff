"""
Конфигурация AI Barber Bot
Production-grade configuration with extended timeouts for hairstyle try-on
"""
import os
from typing import Optional
from dotenv import load_dotenv

# Загрузка переменных окружения
load_dotenv()


class Config:
    """Конфигурация бота"""
    
    # App Version (для cache busting в Telegram WebApp)
    APP_VERSION: str = "20250101_4"  # Формат: YYYYMMDD_N (меняй вручную при деплое фронта)
    
    # Telegram
    TELEGRAM_TOKEN: str = os.getenv("TELEGRAM_TOKEN", "")
    TELEGRAM_WEBHOOK_SECRET: str = os.getenv("TELEGRAM_WEBHOOK_SECRET", "")
    ADMIN_ID: Optional[int] = int(os.getenv("ADMIN_ID", "0")) or None
    
    # Google AI Studio
    GOOGLE_API_KEY: str = os.getenv("GOOGLE_API_KEY", "")
    IMAGES_MODEL: str = os.getenv("IMAGES_MODEL", "gemini-3-pro-image-preview")
    
    # Hair Try-On specific settings
    # Приоритет: HAIR_TRYON_MODEL → IMAGES_MODEL → дефолт gemini-3-pro-image-preview
    # Модель gemini-2.0-flash-preview-image-generation больше не поддерживается (404)
    HAIR_TRYON_MODEL: str = os.getenv("HAIR_TRYON_MODEL") or os.getenv("IMAGES_MODEL", "gemini-3-pro-image-preview")
    
    # Timeouts for hair try-on operations (seconds)
    # These are longer to ensure high-quality results
    HAIR_TRYON_TIMEOUT_SECONDS: int = int(os.getenv("HAIR_TRYON_TIMEOUT_SECONDS", "150"))
    
    # OpenRouter - больше не используется, все AI текстовые запросы через Gemini
    # Оставлено для обратной совместимости, но не используется в коде
    # OPENROUTER_API_KEY: str = os.getenv("OPENROUTER_API_KEY", "")
    # OPENROUTER_BASE_URL: str = os.getenv("OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1")
    # OPENROUTER_MODEL: str = os.getenv("OPENROUTER_MODEL", "x-ai/grok-4.1-fast:free")
    
    # Pexels (для поиска примерных фото стрижек)
    PEXELS_API_KEY: str = os.getenv("PEXELS_API_KEY", "")
    PEXELS_API_BASE_URL: str = os.getenv("PEXELS_API_BASE_URL", "https://api.pexels.com/v1")
    
    # Training applications (Telegram group for training requests)
    TRAINING_TG_CHAT_ID: Optional[str] = os.getenv("TRAINING_TG_CHAT_ID", None)
    
    # Environment
    ENV: str = os.getenv("ENV", "prod")
    
    # Telegram Auth (Mini App)
    # ВАЖНО: На проде должно быть TELEGRAM_AUTH_REQUIRED=true в .env
    TELEGRAM_AUTH_REQUIRED: bool = os.getenv("TELEGRAM_AUTH_REQUIRED", "true").lower() == "true"
    TELEGRAM_AUTH_MAX_AGE_SECONDS: int = int(os.getenv("TELEGRAM_AUTH_MAX_AGE_SECONDS", "86400"))  # 24h
    
    # Пути
    BASE_DIR: str = os.path.dirname(os.path.abspath(__file__))
    DB_PATH: str = os.path.join(BASE_DIR, "db", "barber.sqlite")
    LOGS_DIR: str = os.path.join(BASE_DIR, "logs")
    LOG_FILE: str = os.path.join(LOGS_DIR, "bot.log")
    STYLES_JSON: str = os.path.join(BASE_DIR, "data", "styles.json")
    
    # Ограничения
    MAX_IMAGE_SIZE_MB: int = 8
    MAX_IMAGE_SIZE_BYTES: int = MAX_IMAGE_SIZE_MB * 1024 * 1024
    RATE_LIMIT_SECONDS: int = 5
    
    # Google AI Studio Images API
    IMAGES_BASE_URL: str = "https://generativelanguage.googleapis.com/v1beta"
    
    @classmethod
    def validate(cls) -> bool:
        """Проверка обязательных параметров"""
        if not cls.TELEGRAM_TOKEN:
            raise ValueError("TELEGRAM_TOKEN не задан в .env")
        return True


config = Config()

