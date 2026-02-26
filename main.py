"""
AI Barber Bot - главный файл запуска
"""
import asyncio
import logging
import sys
import os
from logging.handlers import RotatingFileHandler

from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode

from config import config
from services.repo import db
from handlers import start, booking, hairstyle_ai, shop


def setup_logging():
    """Настройка логирования"""
    # Создаём директорию для логов если её нет
    os.makedirs(config.LOGS_DIR, exist_ok=True)
    
    # Формат логов
    log_format = logging.Formatter(
        '%(asctime)s - %(name)s - %(levelname)s - %(message)s',
        datefmt='%Y-%m-%d %H:%M:%S'
    )
    
    # Rotating file handler
    file_handler = RotatingFileHandler(
        config.LOG_FILE,
        maxBytes=10 * 1024 * 1024,  # 10 MB
        backupCount=5,
        encoding='utf-8'
    )
    file_handler.setFormatter(log_format)
    file_handler.setLevel(logging.INFO)
    
    # Console handler
    console_handler = logging.StreamHandler(sys.stdout)
    console_handler.setFormatter(log_format)
    console_handler.setLevel(logging.INFO)
    
    # Root logger
    root_logger = logging.getLogger()
    root_logger.setLevel(logging.INFO)
    root_logger.addHandler(file_handler)
    root_logger.addHandler(console_handler)
    
    # Уменьшаем verbosity сторонних библиотек
    logging.getLogger('aiogram').setLevel(logging.WARNING)
    logging.getLogger('aiohttp').setLevel(logging.WARNING)
    
    logging.info("=" * 50)
    logging.info("AI Barber Bot запускается...")
    logging.info("=" * 50)


class LoggingMiddleware:
    """Middleware для логирования входящих апдейтов"""
    
    async def __call__(self, handler, event, data):
        """Обработка события"""
        # Логируем без персональных данных
        event_type = type(event).__name__
        
        if hasattr(event, 'from_user') and event.from_user:
            user_id = event.from_user.id
            logging.debug(f"Получено событие {event_type} от пользователя {user_id}")
        else:
            logging.debug(f"Получено событие {event_type}")
        
        return await handler(event, data)


async def on_startup(bot: Bot):
    """Действия при запуске бота"""
    logging.info("Удаление webhook (если активен)...")
    await bot.delete_webhook(drop_pending_updates=True)
    logging.info("Webhook удалён, используется polling")
    
    logging.info("Инициализация базы данных...")
    
    # Создаём директорию для БД если её нет
    os.makedirs(os.path.dirname(config.DB_PATH), exist_ok=True)
    
    # Инициализируем БД
    await db.init_db()
    
    logging.info("База данных готова")
    
    # Проверяем наличие styles.json
    if not os.path.exists(config.STYLES_JSON):
        logging.warning(f"Файл {config.STYLES_JSON} не найден!")
    else:
        logging.info("Файл стилей найден")
    
    # Логируем конфигурацию
    logging.info(f"Окружение: {config.ENV}")
    logging.info(f"ADMIN_ID: {config.ADMIN_ID or 'не задан'}")
    
    if config.GOOGLE_API_KEY:
        logging.info("Google API Key: настроен")
        logging.info(f"Images Model: {config.IMAGES_MODEL}")
    else:
        logging.warning("Google API Key НЕ настроен - работа в MOCK режиме!")
    
    logging.info("✅ Бот успешно запущен и готов к работе!")


async def on_shutdown():
    """Действия при остановке бота"""
    logging.info("Остановка бота...")
    logging.info("Бот остановлен")


async def main():
    """Главная функция"""
    # Настройка логирования
    setup_logging()
    
    # Валидация конфига
    try:
        config.validate()
    except ValueError as e:
        logging.error(f"Ошибка конфигурации: {e}")
        sys.exit(1)
    
    # Инициализация бота
    bot = Bot(
        token=config.TELEGRAM_TOKEN,
        default=DefaultBotProperties(parse_mode=ParseMode.HTML)
    )
    
    # Инициализация диспетчера
    dp = Dispatcher()
    
    # Регистрация middleware
    dp.update.outer_middleware(LoggingMiddleware())
    
    # Регистрация роутеров (порядок важен!)
    dp.include_router(start.router)
    dp.include_router(hairstyle_ai.router)
    dp.include_router(booking.router)
    dp.include_router(shop.router)
    
    # Запуск бота
    try:
        await on_startup(bot)
        await dp.start_polling(bot, allowed_updates=dp.resolve_used_update_types())
    except KeyboardInterrupt:
        logging.info("Получен сигнал остановки (Ctrl+C)")
    except Exception as e:
        logging.error(f"Критическая ошибка: {e}", exc_info=True)
    finally:
        await on_shutdown()
        await bot.session.close()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\n✋ Бот остановлен пользователем")
