"""
AI Barber Bot - комбинированный запуск (Telegram Bot + FastAPI Web App)
"""
import asyncio
import logging
import sys
import os
from logging.handlers import RotatingFileHandler

from aiogram import Bot, Dispatcher
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
import uvicorn

from config import config
from services.repo import db
from handlers import start, booking, hairstyle_ai, shop


def setup_logging():
    """Настройка логирования"""
    # Устанавливаем UTF-8 для stdout/stderr на Windows (чтобы избежать ?????? в логах)
    if sys.platform.startswith('win'):
        try:
            if hasattr(sys.stdout, 'reconfigure'):
                sys.stdout.reconfigure(encoding='utf-8')
            if hasattr(sys.stderr, 'reconfigure'):
                sys.stderr.reconfigure(encoding='utf-8')
        except Exception:
            pass  # Если не удалось - не критично
    
    os.makedirs(config.LOGS_DIR, exist_ok=True)
    
    log_format = logging.Formatter(
        '%(asctime)s - %(name)s - %(levelname)s - %(message)s',
        datefmt='%Y-%m-%d %H:%M:%S'
    )
    
    file_handler = RotatingFileHandler(
        config.LOG_FILE,
        maxBytes=10 * 1024 * 1024,
        backupCount=5,
        encoding='utf-8'
    )
    file_handler.setFormatter(log_format)
    file_handler.setLevel(logging.INFO)
    
    console_handler = logging.StreamHandler(sys.stdout)
    console_handler.setFormatter(log_format)
    console_handler.setLevel(logging.INFO)
    
    root_logger = logging.getLogger()
    root_logger.setLevel(logging.INFO)
    root_logger.addHandler(file_handler)
    root_logger.addHandler(console_handler)
    
    logging.getLogger('aiogram').setLevel(logging.WARNING)
    logging.getLogger('aiohttp').setLevel(logging.WARNING)
    
    logging.info("=" * 60)
    logging.info("AI Barber Bot + Web API запускается...")
    logging.info("=" * 60)


class LoggingMiddleware:
    """Middleware для логирования входящих апдейтов"""
    
    async def __call__(self, handler, event, data):
        event_type = type(event).__name__
        
        if hasattr(event, 'from_user') and event.from_user:
            user_id = event.from_user.id
            logging.debug(f"Получено событие {event_type} от пользователя {user_id}")
        else:
            logging.debug(f"Получено событие {event_type}")
        
        return await handler(event, data)


async def on_startup(bot):
    """Действия при запуске"""
    logging.info("Удаление webhook (если активен)...")
    await bot.delete_webhook(drop_pending_updates=True)
    logging.info("Webhook удалён, используется polling")
    
    logging.info("Инициализация базы данных...")
    os.makedirs(os.path.dirname(config.DB_PATH), exist_ok=True)
    await db.init_db()
    logging.info("База данных готова")
    
    if not os.path.exists(config.STYLES_JSON):
        logging.warning(f"Файл {config.STYLES_JSON} не найден!")
    else:
        logging.info("Файл стилей найден")
    
    logging.info(f"Окружение: {config.ENV}")
    logging.info(f"ADMIN_ID: {config.ADMIN_ID or 'не задан'}")
    
    if config.GOOGLE_API_KEY:
        logging.info("Google API Key: настроен")
        logging.info(f"Images Model: {config.IMAGES_MODEL}")
    else:
        logging.warning("Google API Key НЕ настроен!")
    
    logging.info("✅ Telegram Bot готов к работе!")
    logging.info("✅ Web API доступен на http://0.0.0.0:8000")
    logging.info("   📖 Docs: http://0.0.0.0:8000/docs")


async def on_shutdown():
    """Действия при остановке"""
    logging.info("Остановка бота...")
    logging.info("Бот остановлен")


async def start_bot():
    """Запуск Telegram бота"""
    try:
        config.validate()
    except ValueError as e:
        logging.error(f"Ошибка конфигурации: {e}")
        return
    
    bot = Bot(
        token=config.TELEGRAM_TOKEN,
        default=DefaultBotProperties(parse_mode=ParseMode.HTML)
    )
    
    dp = Dispatcher()
    dp.update.outer_middleware(LoggingMiddleware())
    
    # Регистрация роутеров
    dp.include_router(start.router)
    dp.include_router(hairstyle_ai.router)
    dp.include_router(booking.router)
    dp.include_router(shop.router)
    
    try:
        await on_startup(bot)
        await dp.start_polling(bot, allowed_updates=dp.resolve_used_update_types())
    except Exception as e:
        logging.error(f"Ошибка бота: {e}", exc_info=True)
    finally:
        await on_shutdown()
        await bot.session.close()


class UvicornServer:
    """Обёртка для запуска Uvicorn в отдельной задаче"""
    
    def __init__(self, app, host="0.0.0.0", port=8000):
        self.config = uvicorn.Config(
            app,
            host=host,
            port=port,
            log_level="info",
            access_log=True
        )
        self.server = uvicorn.Server(self.config)
    
    async def serve(self):
        """Запуск сервера"""
        await self.server.serve()
    
    async def stop(self):
        """Остановка сервера"""
        self.server.should_exit = True


async def main():
    """Главная функция - запускает и бота, и веб-сервер"""
    setup_logging()
    
    # Импортируем FastAPI app
    from web_app import app as fastapi_app
    
    # Создаём Uvicorn сервер
    web_server = UvicornServer(fastapi_app, host="0.0.0.0", port=8000)
    
    # Запускаем обе задачи параллельно
    try:
        await asyncio.gather(
            start_bot(),           # Telegram бот
            web_server.serve(),    # FastAPI сервер
        )
    except KeyboardInterrupt:
        logging.info("Получен сигнал остановки (Ctrl+C)")
        await web_server.stop()
    except Exception as e:
        logging.error(f"Критическая ошибка: {e}", exc_info=True)


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\n✋ Приложение остановлено пользователем")

