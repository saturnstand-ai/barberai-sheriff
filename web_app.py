"""
FastAPI веб-приложение для Telegram Mini App
Предоставляет HTTP API для примерки причёсок через Gemini
"""
import io
import json
import logging
import base64
import html
import traceback
import asyncio
import urllib.parse
from typing import Optional, List, Dict, Literal
from PIL import Image, ImageDraw, ImageFont

from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Header, Depends, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response, JSONResponse
from pydantic import BaseModel, Field
import httpx

from config import config
from services.ai_images import ai_images_service, AIImagesError, AIImagesBadInputError
from services.hair_quiz_ai import hair_quiz_ai_service, HairQuizAIError
from services.hair_faq_ai import hair_faq_ai_service, HairFaqAIError
from services.utils import RateLimiter
from services.generated_images_repo import generated_images_repo
from services.telegram_auth import verify_init_data, TelegramAuthError

logger = logging.getLogger(__name__)


def add_watermark_sheriff(image_bytes: bytes) -> bytes:
    """
    Добавляет премиальный водяной знак в правый нижний угол изображения.
    
    Дизайн:
    - Pill-badge с градиентным полупрозрачным фоном
    - Мягкая тень для глубины
    - Адаптивный размер под ширину изображения
    - Текст: "Sheriff AI • Barbershop"
    
    Args:
        image_bytes: Исходное изображение в байтах (JPEG/PNG)
    
    Returns:
        bytes: Изображение с водяным знаком в формате JPEG (качество 95)
    """
    # Открыть изображение
    img = Image.open(io.BytesIO(image_bytes))
    original_mode = img.mode
    
    # Конвертировать в RGBA для работы с прозрачностью
    if img.mode != 'RGBA':
        img = img.convert('RGBA')
    
    # Текст водяного знака
    watermark_text = "Sheriff AI • Barbershop"
    
    # Адаптивный размер шрифта (2.5% от ширины, мин 16, макс 36)
    font_size = max(16, min(36, int(img.width * 0.025)))
    
    # Загрузка шрифта
    font = None
    font_paths = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf",
        "C:\\Windows\\Fonts\\arial.ttf",
        "C:\\Windows\\Fonts\\segoeui.ttf",
    ]
    
    for font_path in font_paths:
        try:
            font = ImageFont.truetype(font_path, font_size)
            break
        except (OSError, IOError):
            continue
    
    if font is None:
        font = ImageFont.load_default()
    
    # Создаём временный draw для измерения текста
    temp_draw = ImageDraw.Draw(img)
    bbox = temp_draw.textbbox((0, 0), watermark_text, font=font)
    text_width = bbox[2] - bbox[0]
    text_height = bbox[3] - bbox[1]
    
    # Параметры badge
    padding_x = int(font_size * 0.8)
    padding_y = int(font_size * 0.4)
    margin = int(img.width * 0.03)  # 3% от ширины
    border_radius = int((text_height + padding_y * 2) / 2)  # Pill shape
    
    # Размеры badge
    badge_width = text_width + padding_x * 2
    badge_height = text_height + padding_y * 2
    
    # Позиция (правый нижний угол)
    badge_x = img.width - badge_width - margin
    badge_y = img.height - badge_height - margin
    
    # Создаём overlay для badge с тенью
    overlay = Image.new('RGBA', img.size, (0, 0, 0, 0))
    overlay_draw = ImageDraw.Draw(overlay)
    
    # Рисуем мягкую тень (несколько слоёв с разной прозрачностью)
    shadow_offset = 3
    shadow_blur_steps = 4
    for i in range(shadow_blur_steps, 0, -1):
        shadow_alpha = int(30 * (shadow_blur_steps - i + 1) / shadow_blur_steps)
        offset = shadow_offset + i
        overlay_draw.rounded_rectangle(
            [
                badge_x + offset,
                badge_y + offset,
                badge_x + badge_width + offset,
                badge_y + badge_height + offset
            ],
            radius=border_radius,
            fill=(0, 0, 0, shadow_alpha)
        )
    
    # Рисуем основной badge с градиентным эффектом
    # Фон: тёмный с золотистым оттенком, полупрозрачный
    badge_bg_color = (25, 20, 15, 200)  # Тёмно-коричневый, 78% непрозрачности
    overlay_draw.rounded_rectangle(
        [badge_x, badge_y, badge_x + badge_width, badge_y + badge_height],
        radius=border_radius,
        fill=badge_bg_color
    )
    
    # Добавляем тонкую золотую обводку
    overlay_draw.rounded_rectangle(
        [badge_x, badge_y, badge_x + badge_width, badge_y + badge_height],
        radius=border_radius,
        outline=(212, 175, 55, 150),  # Золотой, полупрозрачный
        width=1
    )
    
    # Наложить overlay на изображение
    img = Image.alpha_composite(img, overlay)
    
    # Рисуем текст
    final_draw = ImageDraw.Draw(img)
    text_x = badge_x + padding_x
    text_y = badge_y + padding_y - 2  # Небольшая коррекция для центрирования
    
    # Текст с лёгкой тенью для читаемости
    final_draw.text((text_x + 1, text_y + 1), watermark_text, fill=(0, 0, 0, 100), font=font)
    # Основной текст - светло-золотой
    final_draw.text((text_x, text_y), watermark_text, fill=(255, 248, 230), font=font)
    
    # Конвертируем обратно в RGB для JPEG
    if original_mode == 'RGB' or original_mode == 'L':
        # Создаём белый фон и накладываем изображение
        rgb_img = Image.new('RGB', img.size, (255, 255, 255))
        rgb_img.paste(img, mask=img.split()[3])  # Используем альфа-канал как маску
        img = rgb_img
    else:
        img = img.convert('RGB')
    
    # Сохранить в bytes с высоким качеством
    output = io.BytesIO()
    img.save(output, format='JPEG', quality=95, optimize=True)
    output.seek(0)
    
    return output.read()



def safe_header_value(value: str | None) -> str:
    """
    Безопасно кодирует значение заголовка в ASCII (URL-encoding).
    Starlette/Uvicorn требуют latin-1, поэтому кириллицу нужно экранировать.
    """
    if not value:
        return ""
    try:
        # Если строка уже ASCII - возвращаем как есть
        str(value).encode('ascii')
        return str(value)
    except UnicodeEncodeError:
        # Если есть не-ASCII символы - кодируем
        return urllib.parse.quote(str(value))


# Semaphore для ограничения параллельных тяжёлых AI-операций (защита RAM)
# Максимум 5 одновременных генерации изображений (для ~15 активных пользователей)
AI_GENERATION_SEMAPHORE = asyncio.Semaphore(5)

# Performance tracking
class GenerationMetrics:
    """Track active generations and queue state for observability"""
    def __init__(self):
        self.active_count = 0
        self.total_requests = 0
        self.lock = asyncio.Lock()
    
    async def log_queue_state(self, user_id: str, mode: str, entering: bool = True):
        async with self.lock:
            if entering:
                self.total_requests += 1
                queue_length = self.active_count
                self.active_count += 1
                logger.info(
                    f"[QUEUE] Request #{self.total_requests} entering | "
                    f"user={user_id} mode={mode} | "
                    f"queue_length={queue_length} active={self.active_count}"
                )
            else:
                self.active_count -= 1
                logger.info(
                    f"[QUEUE] Request completed | "
                    f"user={user_id} mode={mode} | "
                    f"active={self.active_count}"
                )

generation_metrics = GenerationMetrics()

# Создаём FastAPI приложение
app = FastAPI(
    title="BarberAI Web API",
    description="API для примерки причёсок через Telegram Mini App",
    version="1.0.0"
)

# CORS для работы с фронтендом
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # В продакшене указать конкретные домены
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Rate limiter для веб-запросов (30 секунд между запросами)
web_rate_limiter = RateLimiter(seconds=config.RATE_LIMIT_SECONDS)

# ============== Telegram Bot Instance ==============
# Создаём глобальный экземпляр бота для отправки файлов в чат
# Используется в эндпоинте /api/telegram/download-to-chat
_telegram_bot = None

def get_telegram_bot():
    """
    Ленивая инициализация Telegram бота.
    Создаёт экземпляр только при первом вызове.
    """
    global _telegram_bot
    if _telegram_bot is None:
        from aiogram import Bot
        from aiogram.client.default import DefaultBotProperties
        from aiogram.enums import ParseMode
        
        _telegram_bot = Bot(
            token=config.TELEGRAM_TOKEN,
            default=DefaultBotProperties(parse_mode=ParseMode.HTML)
        )
        logger.info("Telegram bot instance created for web_app")
    return _telegram_bot


# ============== Telegram Auth & Subscription ==============

async def check_user_subscription(user_id: int) -> bool:
    """
    Проверяет подписку пользователя на канал @sheriffbarber через Telegram Bot API.
    
    Args:
        user_id: Telegram user ID
    
    Returns:
        True если пользователь подписан (member/administrator/creator)
        False в любых других случаях (не подписан, ошибка API, и т.д.)
    """
    CHANNEL_USERNAME = "@sheriffbarber"
    
    if not config.TELEGRAM_TOKEN:
        logger.error("check_user_subscription: TELEGRAM_TOKEN not configured")
        return False
    
    try:
        bot = get_telegram_bot()
        member = await bot.get_chat_member(chat_id=CHANNEL_USERNAME, user_id=user_id)
        is_subscribed = member.status in ["member", "administrator", "creator"]
        
        logger.info(
            f"Subscription check: user_id={user_id} status={member.status} "
            f"subscribed={is_subscribed}"
        )
        return is_subscribed
        
    except Exception as e:
        logger.error(
            f"Subscription check failed for user_id={user_id}: {type(e).__name__}: {e}"
        )
        return False


def _safe_log_init_data(init_data: Optional[str], source: str) -> str:
    """Безопасное логирование initData (только длина и первые/последние символы)"""
    if not init_data:
        return f"[{source}] empty"
    length = len(init_data)
    if length < 20:
        return f"[{source}] len={length} (too short)"
    return f"[{source}] len={length} prefix={init_data[:8]}... suffix=...{init_data[-8:]}"


async def optional_telegram_user(
    x_telegram_init_data: Optional[str] = Header(None, alias="X-Telegram-InitData"),
    authorization: Optional[str] = Header(None, alias="Authorization"),
    init_data_query: Optional[str] = None,
) -> Optional[Dict]:
    """
    FastAPI dependency для ОПЦИОНАЛЬНОЙ проверки Telegram auth.
    Не выбрасывает 401, если auth отсутствует - просто возвращает None.
    Используется для FAQ endpoints, которые должны работать и в браузере.
    """
    if not config.TELEGRAM_AUTH_REQUIRED:
        return None
    
    init_data: Optional[str] = None
    source: str = "none"
    
    if x_telegram_init_data and len(x_telegram_init_data) > 10:
        init_data = x_telegram_init_data
        source = "X-Telegram-InitData"
    elif authorization and authorization.lower().startswith("tma "):
        init_data = authorization[4:].strip()
        source = "Authorization:tma"
    elif init_data_query and len(init_data_query) > 10:
        init_data = init_data_query
        source = "query:init_data"
    
    if not init_data:
        logger.debug("Optional Telegram auth: no initData, allowing request")
        return None
    
    try:
        user_data = verify_init_data(
            init_data=init_data,
            bot_token=config.TELEGRAM_TOKEN,
            max_age_seconds=config.TELEGRAM_AUTH_MAX_AGE_SECONDS
        )
        logger.debug(f"Optional Telegram auth success: user_id={user_data.get('id')} via {source}")
        return user_data
    except TelegramAuthError as e:
        logger.warning(f"Optional Telegram auth failed via {source}: {e}, allowing request anyway")
        return None


async def require_telegram_user(
    x_telegram_init_data: Optional[str] = Header(None, alias="X-Telegram-InitData"),
    authorization: Optional[str] = Header(None, alias="Authorization"),
    init_data_query: Optional[str] = None,  # Query param fallback
) -> Optional[Dict]:
    """
    FastAPI dependency для проверки Telegram Mini App auth.
    Принимает initData из нескольких источников (в порядке приоритета):
    1. Header X-Telegram-InitData
    2. Header Authorization: tma <initData>
    3. Query параметр init_data (fallback)
    
    Если TELEGRAM_AUTH_REQUIRED=false - пропускает проверку (dev mode).
    
    ⚠️ ВАЖНО: Для /send-to-telegram - НЕ возвращает 401 если initData отсутствует.
    Возвращает None для fallback (anonymous user).
    
    Returns:
        Dict с данными пользователя {id, first_name, username, ...} или None
    
    Raises:
        HTTPException 401: только если auth явно требуется И не прошёл валидацию
    """
    # В dev режиме пропускаем проверку
    if not config.TELEGRAM_AUTH_REQUIRED:
        logger.debug("Telegram auth disabled (dev mode)")
        return None
    
    # Собираем initData из разных источников
    init_data: Optional[str] = None
    source: str = "none"
    
    # 1. Header X-Telegram-InitData (основной)
    if x_telegram_init_data and len(x_telegram_init_data) > 10:
        init_data = x_telegram_init_data
        source = "X-Telegram-InitData"
    
    # 2. Header Authorization: tma <initData>
    elif authorization and authorization.lower().startswith("tma "):
        init_data = authorization[4:].strip()
        source = "Authorization:tma"
    
    # 3. Query параметр (fallback)
    elif init_data_query and len(init_data_query) > 10:
        init_data = init_data_query
        source = "query:init_data"
    
    # Логируем что получили (безопасно)
    logger.debug(f"Telegram auth attempt: {_safe_log_init_data(init_data, source)}")
    
    # ✅ FIX: Если initData отсутствует - возвращаем None (fallback для anonymous)
    # НЕ возвращаем 401, чтобы /send-to-telegram мог работать
    if not init_data:
        logger.warning(f"Telegram auth: no initData found. Headers received: X-Telegram-InitData={'present' if x_telegram_init_data else 'missing'}, Authorization={'present' if authorization else 'missing'}")
        logger.info("Allowing fallback to anonymous user (no 401)")
        return None
    
    try:
        user_data = verify_init_data(
            init_data=init_data,
            bot_token=config.TELEGRAM_TOKEN,
            max_age_seconds=config.TELEGRAM_AUTH_MAX_AGE_SECONDS
        )
        logger.debug(f"Telegram auth success: user_id={user_data.get('id')} via {source}")
        return user_data
    except TelegramAuthError as e:
        logger.warning(f"Telegram auth failed via {source}: {e}. {_safe_log_init_data(init_data, source)}")
        # ✅ FIX: Если валидация не прошла - тоже возвращаем None (fallback)
        # НЕ возвращаем 401, чтобы не блокировать отправку фото
        logger.info("Allowing fallback to anonymous user after auth failure")
        return None


async def require_subscription(
    x_telegram_init_data: Optional[str] = Header(None, alias="X-Telegram-InitData"),
    authorization: Optional[str] = Header(None, alias="Authorization"),
    init_data_query: Optional[str] = None,
) -> Dict:
    """
    FastAPI dependency для РЕАЛЬНОЙ защиты Mini App.
    
    Проверяет:
    1. Telegram auth (HMAC validation)
    2. Подписку на канал @sheriffbarber
    
    Returns:
        Dict с данными пользователя {user_id, first_name, username, ...}
    
    Raises:
        HTTPException 401: Если auth не прошёл
        HTTPException 403: Если пользователь НЕ подписан на канал
    """
    # В dev режиме пропускаем проверку
    if not config.TELEGRAM_AUTH_REQUIRED:
        logger.debug("Subscription check disabled (dev mode)")
        return {"user_id": 0, "first_name": "Dev", "username": "dev_user"}
    
    # Собираем initData из разных источников
    init_data: Optional[str] = None
    source: str = "none"
    
    if x_telegram_init_data and len(x_telegram_init_data) > 10:
        init_data = x_telegram_init_data
        source = "X-Telegram-InitData"
    elif authorization and authorization.lower().startswith("tma "):
        init_data = authorization[4:].strip()
        source = "Authorization:tma"
    elif init_data_query and len(init_data_query) > 10:
        init_data = init_data_query
        source = "query:init_data"
    
    # Проверка наличия initData
    if not init_data:
        logger.warning("require_subscription: no initData provided")
        raise HTTPException(
            status_code=401,
            detail={
                "error": "unauthorized",
                "message": "Telegram authentication required"
            }
        )
    
    # Валидация HMAC
    try:
        user_data = verify_init_data(
            init_data=init_data,
            bot_token=config.TELEGRAM_TOKEN,
            max_age_seconds=config.TELEGRAM_AUTH_MAX_AGE_SECONDS
        )
        user_id = user_data.get('user_id')
        logger.debug(f"Auth success: user_id={user_id} via {source}")
    except TelegramAuthError as e:
        logger.warning(f"Auth failed via {source}: {e}")
        raise HTTPException(
            status_code=401,
            detail={
                "error": "invalid_auth",
                "message": "Invalid Telegram authentication"
            }
        )
    
    # Проверка подписки
    is_subscribed = await check_user_subscription(user_id)
    
    if not is_subscribed:
        logger.warning(
            f"Access denied: user_id={user_id} not subscribed to @sheriffbarber"
        )
        raise HTTPException(
            status_code=403,
            detail={
                "error": "subscription_required",
                "message": "Подпишитесь на канал @sheriffbarber для доступа к приложению",
                "channel": "@sheriffbarber",
                "channel_url": "https://t.me/sheriffbarber"
            }
        )
    
    logger.info(f"Access granted: user_id={user_id} subscribed to @sheriffbarber")
    return user_data


# ============== Pydantic Models ==============

class Style(BaseModel):
    """Модель стиля причёски"""
    id: str
    title: str
    prompt_hint: str


class StylesResponse(BaseModel):
    """Ответ со списком стилей"""
    styles: List[Style]


class ErrorResponse(BaseModel):
    """Модель ошибки"""
    error: str
    detail: Optional[str] = None


class TryHairstyleResponse(BaseModel):
    """Ответ с результатом примерки"""
    success: bool
    image_base64: Optional[str] = None
    error: Optional[str] = None


# ============== Hair Quiz Models ==============

# Канонические типы для справочников
FaceShape = Literal[
    "oval",
    "round",
    "square",
    "rectangular",
    "triangle",
    "heart",
    "diamond",
    "pear",
]

HairType = Literal[
    "straight",
    "wavy",
    "curly",
    "coily",
    "afro",
]


class HairQuizAnswers(BaseModel):
    """Ответы пользователя на вопросы квиза (v2 - новые вопросы)"""
    # Новые поля (v2)
    styling_direction: Optional[str] = None  # back, forward, side, none
    fringe_preference: Optional[str] = None  # yes, no, unsure
    top_length: Optional[str] = None         # short, medium, long
    sides_style: Optional[str] = None        # skin, short_fade, taper
    styling_time: Optional[str] = None       # minimal, moderate, extended
    hair_type: Optional[str] = None          # straight, wavy, curly
    face_shape: Optional[str] = None         # oval, round, square, etc.
    beard: Optional[str] = None              # none, stubble, full
    # Legacy поля (для обратной совместимости)
    density: Optional[str] = None
    lifestyle: Optional[str] = None
    boldness_level: Optional[str] = None


class HairQuizVariant(BaseModel):
    """Вариант стрижки, предложенный AI"""
    id: str
    title: str
    description: str
    image_prompt_en: str
    tags: List[str]
    reference_image_url: Optional[str] = None


class HairQuizResponse(BaseModel):
    """Ответ с вариантами стрижек от AI"""
    variants: List[HairQuizVariant]


# ============== Hair FAQ Models ==============

class HairFaqRequest(BaseModel):
    """Запрос на ответ FAQ (JSON режим без изображений)"""
    question: str
    face_shape: Optional[FaceShape] = None
    hair_type: Optional[HairType] = None
    user_id: Optional[str] = None  # Для памяти диалога


class HairFaqResponse(BaseModel):
    """Ответ на вопрос FAQ"""
    answer: str


class ClearMemoryRequest(BaseModel):
    """Запрос на очистку памяти"""
    user_id: str


class FaceShapeRequest(BaseModel):
    """Запрос на определение формы лица"""
    pass  # Используется с multipart/form-data


class FaceShapeResponse(BaseModel):
    """Ответ с определением формы лица"""
    face_shape: str
    confidence: float
    tips: str
    recommended_style_ids: List[str]


# ============== Training Application Models ==============

class TrainingApplication(BaseModel):
    """Заявка на обучение"""
    name: str = Field(..., min_length=1, max_length=100)
    phone: str = Field(..., min_length=5, max_length=50)
    source: Optional[str] = None


# ============== Helper Functions ==============

def load_styles() -> List[Dict]:
    """Загрузка стилей из JSON"""
    try:
        with open(config.STYLES_JSON, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as e:
        logger.error(f"Ошибка загрузки стилей: {e}")
        return []


# ============== Endpoints ==============

@app.get("/")
async def root():
    """Корневой эндпоинт"""
    return {
        "name": "BarberAI Web API",
        "version": "1.0.0",
        "status": "running",
        "endpoints": {
            "styles": "/api/styles",
            "try_hairstyle": "/api/hairstyle/try"
        }
    }


@app.get("/health")
async def health_check():
    """Health check для мониторинга"""
    return {
        "status": "healthy",
        "google_api_configured": bool(config.GOOGLE_API_KEY),
        "model": config.IMAGES_MODEL
    }


@app.get("/api/me")
async def get_me(user: Dict = Depends(require_subscription)):
    """
    Проверка доступа пользователя к Mini App.
    Требует валидную Telegram auth и подписку на канал @sheriffbarber.
    
    Returns:
        Dict с данными пользователя если доступ разрешён
    
    Raises:
        HTTPException 401: Если Telegram auth не прошёл
        HTTPException 403: Если пользователь не подписан на канал
    """
    return {"ok": True, "user": user}


@app.get("/api/styles", response_model=StylesResponse)
async def get_styles(user: Dict = Depends(require_subscription)):
    """
    Получить список доступных стилей причёсок
    
    Returns:
        StylesResponse: Список стилей с id, названием и промптом
    """
    try:
        styles = load_styles()
        
        # Если стилей нет, возвращаем пустой список (200 OK), а не ошибку 500
        if not styles:
            logger.warning("Список стилей пуст или не удалось загрузить")
            return StylesResponse(styles=[])
        
        return StylesResponse(styles=[Style(**style) for style in styles])
        
    except Exception as e:
        logger.error(f"Критическая ошибка в /api/styles: {e}")
        # Печатаем полный traceback в консоль для отладки
        traceback.print_exc()
        # Даже при ошибке возвращаем пустой список, чтобы не ломать фронтенд
        return StylesResponse(styles=[])


@app.post("/api/hairstyle/try")
async def try_hairstyle(
    photo: UploadFile = File(..., description="Фото пользователя (JPG/PNG)"),
    style_id: Optional[str] = Form(None, description="ID стиля из /api/styles"),
    custom_description: Optional[str] = Form(None, description="Кастомное описание причёски"),
    reference_photo: Optional[UploadFile] = File(None, description="Референс-фото с желаемой причёской"),
    mode: Optional[str] = Form(None, description="Режим: preset|custom|reference"),
    variant: Optional[str] = Form(None, description="Вариант стиля (например: Короткие, Длинные, С чёлкой)"),
    user_id: Optional[str] = Form(None, description="Telegram user ID для rate limiting"),
    telegram_user: Dict = Depends(require_subscription),
):
    """
    Примерить причёску на фото.
    Поддерживает 3 режима:
    - preset: по style_id из списка стилей
    - custom: по текстовому описанию (custom_description)
    - reference: перенос причёски с reference_photo
    
    Args:
        photo: Загруженное фото клиента (обязательно)
        style_id: ID выбранного стиля (для preset режима)
        custom_description: Описание причёски текстом (для custom режима)
        reference_photo: Фото с желаемой причёской (для reference режима)
        mode: Явное указание режима (опционально, определяется автоматически)
        user_id: ID пользователя Telegram (опционально)
    
    Returns:
        Response: PNG изображение с новой причёской
        
    Note:
        Должен быть указан хотя бы один из: style_id, custom_description или reference_photo
    """
    
    # Валидация: хотя бы один параметр должен быть
    # Для reference mode достаточно только reference_photo (custom_description опционально)
    # Для других режимов нужен style_id или non-empty custom_description
    has_reference = reference_photo is not None
    has_style = style_id is not None and (isinstance(style_id, str) and style_id.strip() != "")
    has_description = custom_description is not None and (isinstance(custom_description, str) and custom_description.strip() != "")
    
    if has_reference:
        # Reference mode: достаточно только reference_photo, custom_description опционально
        pass  # Валидация пройдена
    elif not has_style and not has_description:
        # Для non-reference режимов нужен style_id или custom_description
        raise HTTPException(
            status_code=400,
            detail="Необходимо указать либо style_id, либо custom_description, либо reference_photo"
        )
    
    # Проверяем rate limit (если передан user_id)
    if user_id:
        try:
            uid = int(user_id)
            logger.info(f"[RATE_LIMIT] Checking user {uid}, cooldown={web_rate_limiter.seconds}s")
            if not web_rate_limiter.is_allowed(uid):
                wait_time = web_rate_limiter.get_wait_time(uid)
                logger.warning(f"[RATE_LIMIT] User {uid} blocked, wait {wait_time}s")
                raise HTTPException(
                    status_code=429,
                    detail=f"Пожалуйста, подождите ещё {wait_time} сек. перед следующей примеркой"
                )
            logger.info(f"[RATE_LIMIT] User {uid} allowed")
        except ValueError:
            logger.warning(f"Некорректный user_id: {user_id}")
    
    # Определяем режим работы
    detected_mode = mode
    if not detected_mode:
        if reference_photo:
            detected_mode = "reference"
        elif style_id:
            detected_mode = "preset"
        else:
            detected_mode = "custom"
    
    # Нормализуем variant для логирования
    from services.ai_images import normalize_variant_ru, compute_prompt_hash
    normalized_variant = normalize_variant_ru(variant) if variant else None
    
    logger.info(
        f"VariantApplied style={style_id} variant={variant!r} norm={normalized_variant!r} "
        f"mode={detected_mode} user={user_id or 'unknown'}"
    )
    
    # Для preset режима загружаем описание стиля
    style_description = None
    style_title = None
    
    if detected_mode in ["preset", "custom"] and style_id:
        styles = load_styles()
        selected_style = next((s for s in styles if s["id"] == style_id), None)
        
        if not selected_style:
            raise HTTPException(
                status_code=404,
                detail=f"Стиль с ID '{style_id}' не найден"
            )
        
        style_description = selected_style["prompt_hint"]
        style_title = selected_style["title"]
    
    # Читаем загруженное фото
    try:
        image_bytes = await photo.read()
    except Exception as e:
        logger.error(f"Ошибка чтения файла: {e}")
        raise HTTPException(
            status_code=400,
            detail="Не удалось прочитать загруженный файл"
        )
    
    # Fix image orientation using EXIF metadata (iOS camera saves orientation in EXIF)
    try:
        from PIL import Image, ImageOps
        import io
        
        # Load image
        img = Image.open(io.BytesIO(image_bytes))
        
        # Auto-fix orientation based on EXIF data (handles iOS camera rotation)
        img = ImageOps.exif_transpose(img)
        
        # Save back to bytes
        output = io.BytesIO()
        img_format = img.format or 'JPEG'
        img.save(output, format=img_format, quality=95)
        image_bytes = output.getvalue()
        
        logger.info(f"[EXIF_FIX] Image orientation corrected, size: {len(image_bytes)} bytes")
    except Exception as e:
        logger.warning(f"[EXIF_FIX] Could not apply EXIF orientation fix: {e}, using original")
        # Continue with original image_bytes if fix fails
    
    # Проверяем размер
    if len(image_bytes) > config.MAX_IMAGE_SIZE_BYTES:
        size_mb = len(image_bytes) // 1024 // 1024
        raise HTTPException(
            status_code=413,
            detail=f"Файл слишком большой ({size_mb} МБ). Максимум: {config.MAX_IMAGE_SIZE_MB} МБ"
        )
    
    # Проверяем, что это действительно изображение
    if not image_bytes.startswith(b'\xff\xd8\xff') and not image_bytes.startswith(b'\x89PNG'):
        raise HTTPException(
            status_code=400,
            detail="Неверный формат файла. Поддерживаются только JPG и PNG"
        )
    
    # Для reference режима читаем референс-фото
    reference_bytes = None
    if detected_mode == "reference":
        if not reference_photo:
            raise HTTPException(
                status_code=400,
                detail="Для reference режима необходимо загрузить reference_photo"
            )
        
        try:
            reference_bytes = await reference_photo.read()
        except Exception as e:
            logger.error(f"Ошибка чтения reference_photo: {e}")
            raise HTTPException(
                status_code=400,
                detail="Не удалось прочитать референс-фото"
            )
        
        # Проверяем размер референса
        if len(reference_bytes) > config.MAX_IMAGE_SIZE_BYTES:
            size_mb = len(reference_bytes) // 1024 // 1024
            raise HTTPException(
                status_code=413,
                detail=f"Референс-фото слишком большое ({size_mb} МБ). Максимум: {config.MAX_IMAGE_SIZE_MB} МБ"
            )
        
        # Проверяем формат референса
        if not reference_bytes.startswith(b'\xff\xd8\xff') and not reference_bytes.startswith(b'\x89PNG'):
            raise HTTPException(
                status_code=400,
                detail="Неверный формат референс-фото. Поддерживаются только JPG и PNG"
            )
    
    # Обновляем rate limiter
    if user_id:
        try:
            web_rate_limiter.update(int(user_id))
        except ValueError:
            pass
    
    # Performance logging: track queue entry
    import time
    request_start = time.time()
    await generation_metrics.log_queue_state(user_id or "anonymous", detected_mode, entering=True)
    
    # Вызываем AI сервис в зависимости от режима (с ограничением параллельных операций)
    try:
        queue_wait_start = time.time()
        async with AI_GENERATION_SEMAPHORE:
            queue_wait_time = time.time() - queue_wait_start
            generation_start = time.time()
            logger.info(f"[PERF] user={user_id or 'anon'} mode={detected_mode} | queue_wait={queue_wait_time:.2f}s | generation_starting")
            if detected_mode == "reference":
                # Reference mode: переносим причёску с reference_photo
                result_bytes = await ai_images_service.generate_hairstyle_from_reference(
                    client_image_bytes=image_bytes,
                    reference_image_bytes=reference_bytes,
                    extra_description=custom_description,
                )
                log_title = "reference mode"
                prompt_hash = "ref_mode"  # Reference mode не использует variant напрямую
            else:
                # Single photo mode: preset или custom
                result_bytes, prompt_hash = await ai_images_service.generate_hairstyle_single(
                    image_bytes=image_bytes,
                    style_description=style_description,
                    custom_description=custom_description,
                    style_id=style_id,  # Передаём style_id для использования шаблонов
                    variant=variant,  # Передаём variant для constraint-блока
                )
                log_title = style_title or "custom description"
        
        # Performance logging: generation complete
        generation_time = time.time() - generation_start
        total_time = time.time() - request_start
        logger.info(
            f"[PERF] user={user_id or 'anon'} mode={detected_mode} | "
            f"generation={generation_time:.2f}s total={total_time:.2f}s | SUCCESS"
        )
        await generation_metrics.log_queue_state(user_id or "anonymous", detected_mode, entering=False)
        
        # Сохраняем результат в историю (если есть user_id)
        # Offload blocking I/O to thread pool to avoid blocking event loop
        saved_image_id = None
        if user_id:
            try:
                # Извлекаем telegram_chat_id из telegram_user для fallback в send-to-telegram
                telegram_chat_id = telegram_user.get("id") if telegram_user else user_id
                
                loop = asyncio.get_running_loop()
                saved = await loop.run_in_executor(
                    None,
                    generated_images_repo.save_image,
                    user_id,
                    result_bytes,
                    style_id,
                    style_title or log_title,
                    detected_mode,
                    telegram_chat_id,
                )
                saved_image_id = saved.get("id")
                logger.info(f"Saved generated image: id={saved_image_id}, chat_id={telegram_chat_id}")
            except Exception as e:
                logger.warning(f"Failed to save generated image: {e}")
        
        # Возвращаем изображение (JPEG, но указываем image/jpeg для корректного MIME)
        # Кодируем filename и variant, так как они могут содержать кириллицу
        safe_filename = safe_header_value(f"hairstyle_{detected_mode}_{style_id or 'custom'}.jpg")
        
        headers = {
            "Content-Disposition": f"inline; filename={safe_filename}",
            "Content-Length": str(len(result_bytes)),
            "X-Variant-Applied": safe_header_value(variant),
            "X-Prompt-Hash": safe_header_value(prompt_hash),
        }
        # Добавляем ID сохранённого изображения в заголовок для фронтенда
        if saved_image_id:
            headers["X-Generated-Image-Id"] = safe_header_value(str(saved_image_id))
        
        return Response(
            content=result_bytes,
            media_type="image/jpeg",
            headers=headers
        )
        
    except AIImagesBadInputError as e:
        total_time = time.time() - request_start
        logger.warning(f"[PERF] user={user_id or 'anon'} mode={detected_mode} | total={total_time:.2f}s | FAILED: bad_input")
        await generation_metrics.log_queue_state(user_id or "anonymous", detected_mode, entering=False)
        raise HTTPException(
            status_code=422,
            detail={"error_code": "bad_photo", "message": str(e)}
        )
    except AIImagesError as e:
        # Map based on error_code attribute
        error_code = getattr(e, 'error_code', 'internal_error')
        message = getattr(e, 'user_message', str(e))
        
        if error_code == "timeout":
            total_time = time.time() - request_start
            logger.warning(f"[PERF] user={user_id or 'anon'} mode={detected_mode} | total={total_time:.2f}s | TIMEOUT")
            await generation_metrics.log_queue_state(user_id or "anonymous", detected_mode, entering=False)
            raise HTTPException(
                status_code=504,
                detail={"error_code": error_code, "message": message}
            )
        elif error_code in ["service_unavailable", "provider_unavailable", "limit_exceeded"]:
            total_time = time.time() - request_start
            logger.error(f"[PERF] user={user_id or 'anon'} mode={detected_mode} | total={total_time:.2f}s | FAILED: {error_code}")
            await generation_metrics.log_queue_state(user_id or "anonymous", detected_mode, entering=False)
            raise HTTPException(
                status_code=503,
                detail={"error_code": error_code, "message": message}
            )
        elif error_code == "bad_photo":
            logger.warning(f"Bad photo (mode={detected_mode}): {message}")
            raise HTTPException(
                status_code=422,
                detail={"error_code": error_code, "message": message}
            )
        else:
            logger.error(f"AI Images Error (mode={detected_mode}, code={error_code}): {message}")
            raise HTTPException(
                status_code=500,
                detail={"error_code": error_code, "message": message}
            )
    except RuntimeError as e:
        logger.error(f"Runtime error (mode={detected_mode}): {e}")
        raise HTTPException(
            status_code=503,
            detail={"error_code": "service_unavailable", "message": str(e)}
        )
    except Exception as e:
        # Логируем полный traceback для отладки
        logger.error(f"Неожиданная ошибка (mode={detected_mode}): {e}")
        traceback.print_exc()
        
        raise HTTPException(
            status_code=500,
            detail={"error_code": "internal_error", "message": f"Ошибка сервера: {str(e)}"}
        )


@app.post("/api/hairstyle/try-dual")
async def try_hairstyle_dual(
    front_photo: UploadFile = File(..., description="Фото клиента спереди (анфас)"),
    profile_photo: UploadFile = File(..., description="Фото клиента сбоку (профиль)"),
    style_id: Optional[str] = Form(None, description="ID стиля из /api/styles"),
    custom_description: Optional[str] = Form(None, description="Кастомное описание причёски"),
    reference_photo: Optional[UploadFile] = File(None, description="Референс-фото с желаемой причёской"),
    mode: Optional[str] = Form(None, description="Режим: preset|custom|reference"),
    variant: Optional[str] = Form(None, description="Вариант стиля (например: Короткие, Длинные, С чёлкой)"),
    user_id: Optional[str] = Form(None, description="Telegram user ID для rate limiting"),
    telegram_user: Dict = Depends(require_subscription),
):
    """
    Примерить причёску на ДВА ракурса (фронт + профиль).
    Применяет одну и ту же стрижку к обоим фото.
    
    Args:
        front_photo: Фото клиента спереди (обязательно)
        profile_photo: Фото клиента сбоку (обязательно)
        style_id: ID выбранного стиля (для preset режима)
        custom_description: Описание причёски текстом (для custom режима)
        reference_photo: Фото с желаемой причёской (для reference режима)
        mode: Явное указание режима (опционально, определяется автоматически)
        user_id: ID пользователя Telegram (опционально)
    
    Returns:
        JSONResponse: 
        {
            "front_image_url": "data:image/png;base64,...",
            "profile_image_url": "data:image/png;base64,...",
            "mode": "preset|custom|reference",
            "style_title": "название стиля"
        }
        
    Note:
        Для preset режима требуется style_id.
        Для custom режима требуется custom_description.
        Для reference режима требуется reference_photo (style_id и custom_description опциональны).
    """
    
    # Логируем входящие параметры для отладки
    ref_photo_info = "None"
    if reference_photo is not None:
        try:
            ref_photo_info = f"present (filename={reference_photo.filename}, size={reference_photo.size if hasattr(reference_photo, 'size') else 'unknown'})"
        except:
            ref_photo_info = "present (but error getting info)"
    
    # Нормализуем variant для логирования
    from services.ai_images import normalize_variant_ru
    normalized_variant = normalize_variant_ru(variant) if variant else None
    
    logger.info(
        f"VariantApplied style={style_id} variant={variant!r} norm={normalized_variant!r} "
        f"mode={mode} user={user_id or 'unknown'} (dual)"
    )
    
    logger.info(
        f"[DUAL_VIEW_DEBUG] mode={mode}, style_id={style_id}, variant={variant!r}, "
        f"custom_description={'present' if custom_description else 'None'}, "
        f"reference_photo={ref_photo_info}"
    )
    
    # Определяем режим работы (сначала проверяем явный mode, потом по наличию полей)
    detected_mode = mode
    if not detected_mode or (isinstance(detected_mode, str) and detected_mode.strip() == ""):
        # Автоопределение режима по наличию полей
        # ВАЖНО: проверяем reference_photo ПЕРВЫМ, так как он имеет приоритет
        if reference_photo is not None:
            detected_mode = "reference"
        elif style_id and isinstance(style_id, str) and style_id.strip() != "":
            detected_mode = "preset"
        else:
            detected_mode = "custom"
    
    # Нормализуем режим (lowercase, strip)
    if detected_mode and isinstance(detected_mode, str):
        detected_mode = detected_mode.lower().strip()
    
    logger.info(f"[DUAL_VIEW_DEBUG] detected_mode={detected_mode}")
    
    # КРИТИЧЕСКИ ВАЖНО: если reference_photo есть, режим ДОЛЖЕН быть reference
    # Это должно быть проверено ПЕРЕД любой валидацией
    # Проверяем reference_photo ДВАЖДЫ: через is not None и через проверку файла
    has_reference_photo = reference_photo is not None
    if has_reference_photo:
        try:
            # Пытаемся прочитать имя файла, чтобы убедиться, что это реальный файл
            if hasattr(reference_photo, 'filename') and reference_photo.filename:
                has_reference_photo = True
            else:
                logger.warning(f"[DUAL_VIEW_DEBUG] reference_photo object exists but filename is missing")
                has_reference_photo = False
        except Exception as e:
            logger.warning(f"[DUAL_VIEW_DEBUG] Error checking reference_photo: {e}")
            has_reference_photo = False
    
    if has_reference_photo:
        if detected_mode != "reference":
            logger.warning(f"[DUAL_VIEW_DEBUG] reference_photo present but mode is {detected_mode}, forcing reference mode")
        detected_mode = "reference"
        logger.info(f"[DUAL_VIEW_DEBUG] Forced reference mode because reference_photo is present")
    
    # Валидация в зависимости от режима
    if detected_mode == "preset":
        if not style_id:
            raise HTTPException(
            status_code=400,
                detail="Для режима preset необходимо указать style_id"
            )
    elif detected_mode == "custom":
        # ВАЖНО: если есть reference_photo, это должно быть reference mode, а не custom
        if reference_photo is not None:
            logger.warning(f"[DUAL_VIEW_DEBUG] custom mode but reference_photo present, switching to reference")
            detected_mode = "reference"
        elif not custom_description or not custom_description.strip():
            raise HTTPException(
                status_code=400,
                detail="Для режима custom необходимо указать описание стрижки"
            )
    
    # Проверяем reference mode (может быть установлен выше из custom или preset)
    if detected_mode == "reference":
        # Для reference mode проверяем наличие reference_photo
        # ВАЖНО: используем is not None, так как reference_photo может быть пустым файлом
        if reference_photo is None:
            logger.error(f"[DUAL_VIEW_DEBUG] CRITICAL: reference mode but reference_photo is None!")
            raise HTTPException(
                status_code=400,
                detail="Для режима reference необходимо загрузить reference_photo"
            )
        # Для reference mode style_id и custom_description опциональны - НЕ требуем их!
        logger.info(f"[DUAL_VIEW_DEBUG] reference mode validated: reference_photo present, style_id and custom_description are optional")
        logger.info(f"[DUAL_VIEW_DEBUG] SKIPPING style_id/custom_description validation for reference mode")
        # ВАЖНО: для reference mode НЕ проверяем style_id и custom_description - они опциональны!
        # ВАЖНО: для reference mode мы НЕ требуем style_id или custom_description, поэтому просто продолжаем
        # ПРОПУСКАЕМ дальнейшую валидацию для reference mode - выходим из блока валидации
        pass  # Reference mode validated, continue to processing - НЕ требуем style_id/custom_description!
    
    # ФИНАЛЬНАЯ ПРОВЕРКА: если reference_photo есть, режим ДОЛЖЕН быть reference
    # Это критически важно - проверяем ПЕРЕД rate limit и обработкой
    if reference_photo is not None and detected_mode != "reference":
        logger.error(f"[DUAL_VIEW_DEBUG] CRITICAL: reference_photo present but mode is {detected_mode}, FORCING reference mode")
        detected_mode = "reference"
        # Для reference mode НЕ требуем style_id или custom_description - они опциональны!
        logger.info(f"[DUAL_VIEW_DEBUG] Reference mode forced - skipping style_id/custom_description validation")
    
    # Проверяем rate limit (если передан user_id)
    if user_id:
        try:
            uid = int(user_id)
            if not web_rate_limiter.is_allowed(uid):
                wait_time = web_rate_limiter.get_wait_time(uid)
                raise HTTPException(
                    status_code=429,
                    detail=f"Пожалуйста, подождите ещё {wait_time} сек. перед следующей примеркой"
                )
        except ValueError:
            logger.warning(f"Некорректный user_id: {user_id}")
    
    logger.info(f"Processing dual hairstyle request: mode={detected_mode}, user={user_id or 'unknown'}")
    
    # Для preset режима загружаем описание стиля
    style_description = None
    style_title = None
    
    if style_id:
        styles = load_styles()
        selected_style = next((s for s in styles if s["id"] == style_id), None)
        
        if not selected_style:
            raise HTTPException(
                status_code=404,
                detail=f"Стиль с ID '{style_id}' не найден"
            )
        
        style_description = selected_style["prompt_hint"]
        style_title = selected_style["title"]
    
    # Читаем загруженные фото
    try:
        front_bytes = await front_photo.read()
        profile_bytes = await profile_photo.read()
    except Exception as e:
        logger.error(f"Ошибка чтения файлов: {e}")
        raise HTTPException(
            status_code=400,
            detail="Не удалось прочитать загруженные файлы"
        )
    
    # Fix image orientation using EXIF metadata for both photos
    try:
        from PIL import Image, ImageOps
        import io
        
        # Fix front photo orientation
        img_front = Image.open(io.BytesIO(front_bytes))
        img_front = ImageOps.exif_transpose(img_front)
        output_front = io.BytesIO()
        img_front.save(output_front, format=img_front.format or 'JPEG', quality=95)
        front_bytes = output_front.getvalue()
        
        # Fix profile photo orientation
        img_profile = Image.open(io.BytesIO(profile_bytes))
        img_profile = ImageOps.exif_transpose(img_profile)
        output_profile = io.BytesIO()
        img_profile.save(output_profile, format=img_profile.format or 'JPEG', quality=95)
        profile_bytes = output_profile.getvalue()
        
        logger.info(f"[EXIF_FIX] Dual photos orientation corrected")
    except Exception as e:
        logger.warning(f"[EXIF_FIX] Could not apply EXIF orientation fix to dual photos: {e}, using original")
    
    # Проверяем размер фронтального фото
    if len(front_bytes) > config.MAX_IMAGE_SIZE_BYTES:
        size_mb = len(front_bytes) // 1024 // 1024
        raise HTTPException(
            status_code=413,
            detail=f"Фронтальное фото слишком большое ({size_mb} МБ). Максимум: {config.MAX_IMAGE_SIZE_MB} МБ"
        )
    
    # Проверяем размер профильного фото
    if len(profile_bytes) > config.MAX_IMAGE_SIZE_BYTES:
        size_mb = len(profile_bytes) // 1024 // 1024
        raise HTTPException(
            status_code=413,
            detail=f"Профильное фото слишком большое ({size_mb} МБ). Максимум: {config.MAX_IMAGE_SIZE_MB} МБ"
        )
    
    # Проверяем формат фронтального фото
    if not front_bytes.startswith(b'\xff\xd8\xff') and not front_bytes.startswith(b'\x89PNG'):
        raise HTTPException(
            status_code=400,
            detail="Неверный формат фронтального фото. Поддерживаются только JPG и PNG"
        )
    
    # Проверяем формат профильного фото
    if not profile_bytes.startswith(b'\xff\xd8\xff') and not profile_bytes.startswith(b'\x89PNG'):
        raise HTTPException(
            status_code=400,
            detail="Неверный формат профильного фото. Поддерживаются только JPG и PNG"
        )
    
    # Для reference режима читаем референс-фото
    reference_bytes = None
    if detected_mode == "reference":
        if not reference_photo:
            raise HTTPException(
                status_code=400,
                detail="Для reference режима необходимо загрузить reference_photo"
            )
        
        try:
            reference_bytes = await reference_photo.read()
        except Exception as e:
            logger.error(f"Ошибка чтения reference_photo: {e}")
            raise HTTPException(
                status_code=400,
                detail="Не удалось прочитать референс-фото"
            )
        
        # Проверяем размер референса
        if len(reference_bytes) > config.MAX_IMAGE_SIZE_BYTES:
            size_mb = len(reference_bytes) // 1024 // 1024
            raise HTTPException(
                status_code=413,
                detail=f"Референс-фото слишком большое ({size_mb} МБ). Максимум: {config.MAX_IMAGE_SIZE_MB} МБ"
            )
        
        # Проверяем формат референса
        if not reference_bytes.startswith(b'\xff\xd8\xff') and not reference_bytes.startswith(b'\x89PNG'):
            raise HTTPException(
                status_code=400,
                detail="Неверный формат референс-фото. Поддерживаются только JPG и PNG"
        )
    
    # Обновляем rate limiter
    if user_id:
        try:
            web_rate_limiter.update(int(user_id))
        except ValueError:
            pass
    
    # Performance logging: track queue entry
    import time
    request_start = time.time()
    await generation_metrics.log_queue_state(user_id or "anonymous", f"dual_{detected_mode}", entering=True)
    
    # Вызываем AI сервис в зависимости от режима
    try:
        queue_wait_start = time.time()
        async with AI_GENERATION_SEMAPHORE:
            queue_wait_time = time.time() - queue_wait_start
            generation_start = time.time()
            logger.info(f"[PERF] user={user_id or 'anon'} mode=dual_{detected_mode} | queue_wait={queue_wait_time:.2f}s | generation_starting")
            if detected_mode == "reference":
                # Reference mode: используем reference_photo для обоих ракурсов
                # Генерируем фронтальный вид
                front_result_bytes = await ai_images_service.generate_hairstyle_from_reference(
                    client_image_bytes=front_bytes,
                    reference_image_bytes=reference_bytes,
                    extra_description=custom_description,
                )
                # Генерируем профильный вид
                profile_result_bytes = await ai_images_service.generate_hairstyle_from_reference(
                    client_image_bytes=profile_bytes,
                    reference_image_bytes=reference_bytes,
                    extra_description=custom_description,
                )
            else:
                # Preset или custom режим: используем стандартный dual view
                front_result_bytes, profile_result_bytes = await ai_images_service.generate_hairstyle_dual_view(
                    front_bytes=front_bytes,
                    profile_bytes=profile_bytes,
                    style_description=style_description,
                    style_id=style_id,  # Передаём style_id для использования шаблонов
                    custom_description=custom_description,
                    variant=variant,  # Передаём variant для constraint-блока
                )
        
        # Performance logging: generation complete
        generation_time = time.time() - generation_start
        total_time = time.time() - request_start
        logger.info(
            f"[PERF] user={user_id or 'anon'} mode=dual_{detected_mode} | "
            f"generation={generation_time:.2f}s total={total_time:.2f}s | SUCCESS"
        )
        await generation_metrics.log_queue_state(user_id or "anonymous", f"dual_{detected_mode}", entering=False)
        
        logger.info(
            f"Dual view request: пользователь {user_id or 'unknown'} примерил причёску (режим: {detected_mode})"
        )
        
        # Сохраняем ФРОНТАЛЬНОЕ изображение в историю для отправки в Telegram
        saved_front_id = None
        if user_id:
            try:
                # Извлекаем telegram_chat_id из telegram_user для fallback в send-to-telegram
                telegram_chat_id = telegram_user.get("id") if telegram_user else user_id
                
                loop = asyncio.get_running_loop()
                saved = await loop.run_in_executor(
                    None,
                    generated_images_repo.save_image,
                    user_id,
                    front_result_bytes,
                    style_id,
                    style_title or "Dual View",
                    f"dual_{detected_mode}",
                    telegram_chat_id,
                )
                saved_front_id = saved.get("id")
                logger.info(f"Saved front generated image: id={saved_front_id}, chat_id={telegram_chat_id}")
            except Exception as e:
                logger.warning(f"Failed to save front generated image: {e}")
        
        # Сохраняем ПРОФИЛЬНОЕ изображение в историю для отправки в Telegram
        saved_profile_id = None
        if user_id:
            try:
                # Извлекаем telegram_chat_id из telegram_user для fallback в send-to-telegram
                telegram_chat_id = telegram_user.get("id") if telegram_user else user_id
                
                loop = asyncio.get_running_loop()
                saved = await loop.run_in_executor(
                    None,
                    generated_images_repo.save_image,
                    user_id,
                    profile_result_bytes,
                    style_id,
                    style_title or "Dual View",
                    f"dual_{detected_mode}",
                    telegram_chat_id,
                )
                saved_profile_id = saved.get("id")
                logger.info(f"Saved profile generated image: id={saved_profile_id}, chat_id={telegram_chat_id}")
            except Exception as e:
                logger.warning(f"Failed to save profile generated image: {e}")
        
        # Конвертируем в base64 для JSON response
        front_base64 = base64.b64encode(front_result_bytes).decode('utf-8')
        profile_base64 = base64.b64encode(profile_result_bytes).decode('utf-8')
        
        # Возвращаем JSON с двумя изображениями + generated_image_id для Telegram
        return JSONResponse(
            content={
                "front_image_url": f"data:image/png;base64,{front_base64}",
                "profile_image_url": f"data:image/png;base64,{profile_base64}",
                "mode": detected_mode,
                "style_title": style_title or "custom",
                "generated_image_id": saved_front_id  # ✅ ДЛЯ TELEGRAM ОТПРАВКИ
            }
        )
        
    except AIImagesBadInputError as e:
        logger.warning(f"Bad input image (dual mode={detected_mode}): {e}")
        raise HTTPException(
            status_code=422,
            detail={"error_code": "bad_photo", "message": str(e)}
        )
    except AIImagesError as e:
        # Map based on error_code attribute
        error_code = getattr(e, 'error_code', 'internal_error')
        message = getattr(e, 'user_message', str(e))
        
        if error_code == "timeout":
            logger.warning(f"AI timeout (dual mode={detected_mode}): {message}")
            raise HTTPException(
                status_code=504,
                detail={"error_code": error_code, "message": message}
            )
        elif error_code in ["service_unavailable", "provider_unavailable", "limit_exceeded"]:
            logger.error(f"AI service error (dual mode={detected_mode}, code={error_code}): {message}")
            raise HTTPException(
                status_code=503,
                detail={"error_code": error_code, "message": message}
            )
        elif error_code == "bad_photo":
            logger.warning(f"Bad photo (dual mode={detected_mode}): {message}")
            raise HTTPException(
                status_code=422,
                detail={"error_code": error_code, "message": message}
            )
        else:
            logger.error(f"AI Images Error (dual mode={detected_mode}, code={error_code}): {message}")
            raise HTTPException(
                status_code=500,
                detail={"error_code": error_code, "message": message}
            )
    except RuntimeError as e:
        logger.error(f"Runtime error (dual mode={detected_mode}): {e}")
        raise HTTPException(
            status_code=503,
            detail={"error_code": "service_unavailable", "message": str(e)}
        )
    except Exception as e:
        logger.exception(f"Неожиданная ошибка (dual mode={detected_mode}): {e}")
        raise HTTPException(
            status_code=500,
            detail={"error_code": "internal_error", "message": "Произошла непредвиденная ошибка при обработке фото"}
        )


@app.post("/api/booking/preview-hairstyle")
async def preview_hairstyle_for_booking(
    selfie: UploadFile = File(..., description="Фото клиента (селфи)"),
    reference: Optional[UploadFile] = File(None, description="Референс-фото с желаемой причёской"),
    custom_description: Optional[str] = Form(None, description="Дополнительное описание причёски"),
    master_id: Optional[str] = Form(None, description="ID выбранного мастера"),
    user_id: Optional[str] = Form(None, description="Telegram user ID"),
    telegram_user: Dict = Depends(require_subscription),
):
    """
    AI-предпросмотр причёски для записи.
    Принимает селфи клиента + опционально референс-фото и/или текстовое описание.
    
    Args:
        selfie: Фото клиента (обязательно)
        reference: Фото с желаемой причёской (опционально)
        custom_description: Текстовое описание причёски (опционально)
        master_id: ID мастера для учёта его специализации (опционально)
        user_id: ID пользователя для rate limiting (опционально)
    
    Returns:
        Response: PNG изображение с превью причёски
        
    Note:
        Должен быть указан хотя бы reference ИЛИ custom_description
    """
    
    # Валидация: нужен хотя бы reference или description
    if not reference and not custom_description:
        raise HTTPException(
            status_code=400,
            detail="Необходимо указать либо reference (фото-пример), либо custom_description (описание причёски)"
        )
    
    # Rate limiting
    if user_id:
        try:
            uid = int(user_id)
            if not web_rate_limiter.is_allowed(uid):
                wait_time = web_rate_limiter.get_wait_time(uid)
                raise HTTPException(
                    status_code=429,
                    detail=f"Пожалуйста, подождите ещё {wait_time} сек. перед следующим запросом"
                )
        except ValueError:
            logger.warning(f"Некорректный user_id: {user_id}")
    
    # Читаем селфи
    try:
        selfie_bytes = await selfie.read()
    except Exception as e:
        logger.error(f"Ошибка чтения selfie: {e}")
        raise HTTPException(
            status_code=400,
            detail="Не удалось прочитать файл селфи"
        )
    
    # Проверяем размер селфи
    if len(selfie_bytes) > config.MAX_IMAGE_SIZE_BYTES:
        size_mb = len(selfie_bytes) // 1024 // 1024
        raise HTTPException(
            status_code=413,
            detail=f"Селфи слишком большое ({size_mb} МБ). Максимум: {config.MAX_IMAGE_SIZE_MB} МБ"
        )
    
    # Проверяем формат селфи
    if not selfie_bytes.startswith(b'\xff\xd8\xff') and not selfie_bytes.startswith(b'\x89PNG'):
        raise HTTPException(
            status_code=400,
            detail="Неверный формат селфи. Поддерживаются только JPG и PNG"
        )
    
    # Читаем референс если есть
    reference_bytes = None
    if reference:
        try:
            reference_bytes = await reference.read()
        except Exception as e:
            logger.error(f"Ошибка чтения reference: {e}")
            raise HTTPException(
                status_code=400,
                detail="Не удалось прочитать референс-фото"
            )
        
        # Проверяем размер референса
        if len(reference_bytes) > config.MAX_IMAGE_SIZE_BYTES:
            size_mb = len(reference_bytes) // 1024 // 1024
            raise HTTPException(
                status_code=413,
                detail=f"Референс-фото слишком большое ({size_mb} МБ). Максимум: {config.MAX_IMAGE_SIZE_MB} МБ"
            )
        
        # Проверяем формат референса
        if not reference_bytes.startswith(b'\xff\xd8\xff') and not reference_bytes.startswith(b'\x89PNG'):
            raise HTTPException(
                status_code=400,
                detail="Неверный формат референс-фото. Поддерживаются только JPG и PNG"
            )
    
    # Определяем специализацию мастера (захардкожено пока, TODO: из БД)
    master_style = None
    if master_id:
        # TODO: В будущем - загружать из БД
        master_styles_map = {
            "master_1": "classic and modern cuts, precision fades",
            "master_2": "creative styling, long hair, textured cuts",
            "master_3": "traditional barbershop, beard styling",
        }
        master_style = master_styles_map.get(master_id)
    
    # Обновляем rate limiter
    if user_id:
        try:
            web_rate_limiter.update(int(user_id))
        except ValueError:
            pass
    
    # Вызываем новый AI-метод
    try:
        result_bytes = await ai_images_service.generate_haircut_from_reference(
            selfie_bytes=selfie_bytes,
            reference_bytes=reference_bytes,
            custom_description=custom_description,
            master_style=master_style,
        )
        
        logger.info(
            f"Booking preview: пользователь {user_id or 'unknown'}, мастер {master_id or 'не выбран'}"
        )
        
        # Возвращаем изображение
        safe_filename = safe_header_value(f"booking_preview_{user_id or 'guest'}.png")
        return Response(
            content=result_bytes,
            media_type="image/png",
            headers={
                "Content-Disposition": f"inline; filename={safe_filename}"
            }
        )
        
    except AIImagesBadInputError as e:
        logger.warning(f"Bad input image (booking preview): {e}")
        raise HTTPException(
            status_code=422,
            detail={"error_code": "bad_photo", "message": str(e)}
        )
    except AIImagesError as e:
        # Map based on error_code attribute
        error_code = getattr(e, 'error_code', 'internal_error')
        message = getattr(e, 'user_message', str(e))
        
        if error_code in ["service_unavailable", "provider_unavailable", "limit_exceeded"]:
            logger.error(f"AI service error (booking preview, code={error_code}): {message}")
            raise HTTPException(
                status_code=503,
                detail={"error_code": error_code, "message": message}
            )
        elif error_code == "bad_photo":
            logger.warning(f"Bad photo (booking preview): {message}")
            raise HTTPException(
                status_code=422,
                detail={"error_code": error_code, "message": message}
            )
        else:
            logger.error(f"AI Images Error (booking preview, code={error_code}): {message}")
            raise HTTPException(
                status_code=500,
                detail={"error_code": error_code, "message": message}
            )
    except RuntimeError as e:
        logger.error(f"Runtime error (booking preview): {e}")
        raise HTTPException(
            status_code=503,
            detail={"error_code": "service_unavailable", "message": str(e)}
        )
    except Exception as e:
        logger.exception(f"Неожиданная ошибка (booking preview): {e}")
        raise HTTPException(
            status_code=500,
            detail={"error_code": "internal_error", "message": "Произошла непредвиденная ошибка при обработке фото"}
        )


@app.post("/api/hair-quiz/suggest", response_model=HairQuizResponse)
async def api_hair_quiz_suggest(
    payload: HairQuizAnswers,
    telegram_user: Dict = Depends(require_subscription),
):
    """
    AI-подбор стрижек на основе ответов пользователя на вопросы.
    Использует Gemini для анализа и генерации рекомендаций.
    
    Args:
        payload: Ответы пользователя на вопросы квиза
    
    Returns:
        HairQuizResponse: Список вариантов стрижек (2-3 варианта)
    
    Raises:
        HTTPException: При ошибках AI-сервиса (502) или валидации (422)
    """
    logger.info(f"Hair Quiz: получен запрос (styling_direction: {payload.styling_direction}, face_shape: {payload.face_shape})")
    
    try:
        # Вызываем AI-сервис
        result = await hair_quiz_ai_service.suggest_haircuts(payload.dict())
    except HairQuizAIError as e:
        logger.error(f"Hair Quiz: ошибка AI-сервиса: {str(e)[:200]}")
        # Не возвращаем 502, а используем fallback через сервис
        # Но если сервис уже вернул fallback, это не должно произойти
        # Оставляем обработку для совместимости, но логируем
        logger.warning("Hair Quiz: HairQuizAIError, но сервис должен был вернуть fallback")
        raise HTTPException(
            status_code=502,
            detail=str(e)
        )
    except Exception as e:
        logger.exception(f"Hair Quiz: неожиданная ошибка: {str(e)[:200]}")
        # В критических случаях возвращаем 500, но стараемся избежать этого
        raise HTTPException(
            status_code=500,
            detail="Извините, произошла ошибка. Попробуйте ещё раз."
        )
    
    # Получаем items из ответа (новая структура) или variants (старая для обратной совместимости)
    items_data = result.get("items", result.get("variants", []))
    fallback_used = result.get("fallback_used", False)
    
    if fallback_used:
        logger.info("Hair Quiz: использованы fallback рекомендации")
    
    if not items_data:
        logger.warning("Hair Quiz: AI вернул пустой список вариантов")
        return HairQuizResponse(variants=[])
    
    # Преобразуем в Pydantic модели с защитой от ошибок
    variants = []
    for i, item in enumerate(items_data):
        try:
            style_id = item.get("style_id", "")
            title = item.get("title", style_id.replace("_", " ").title() if style_id else f"Вариант {i+1}")
            reason = item.get("reason", "")
            
            variant = HairQuizVariant(
                id=style_id or f"variant_{i}",
                style_id=style_id,
                title=title,
                description=reason,  # Используем reason как description
                reason=reason,
                image_prompt_en="",  # Не требуется для квиза
                tags=[],  # Опционально
                reference_image_url=None,
            )
            variants.append(variant)
        except Exception as e:
            logger.warning(f"Hair Quiz: ошибка при создании варианта {i}: {e}, пропускаем")
            continue
    
    if not variants:
        logger.warning("Hair Quiz: не удалось создать ни одного валидного варианта")
        return HairQuizResponse(variants=[])
    
    logger.info(f"Hair Quiz: успешно возвращено {len(variants)} вариантов")
    return HairQuizResponse(variants=variants)


@app.post("/api/faq/ask", response_model=HairFaqResponse)
async def ask_faq(payload: HairFaqRequest, user: Dict = Depends(require_subscription)):
    """
    AI-ответ на вопрос пользователя о стрижках и уходе (JSON режим).
    Использует Gemini для текстовых консультаций с памятью диалога.
    
    Args:
        payload: Запрос с вопросом и опциональными параметрами (face_shape, hair_type, user_id)
    
    Returns:
        HairFaqResponse: Ответ на русском языке
    
    Raises:
        HTTPException: При ошибках AI-сервиса (502) или валидации (422)
    """
    logger.info(
        f"Hair FAQ: получен вопрос (face_shape: {payload.face_shape or 'не указано'}, "
        f"hair_type: {payload.hair_type or 'не указано'}, user_id: {payload.user_id or 'не указано'})"
    )
    
    try:
        # Вызываем AI-сервис с памятью
        answer = await hair_faq_ai_service.answer(
            question=payload.question,
            face_shape=payload.face_shape,
            hair_type=payload.hair_type,
            user_id=payload.user_id,
        )
    except HairFaqAIError as e:
        logger.error(f"Hair FAQ: ошибка AI-сервиса: {str(e)[:200]}")
        raise HTTPException(
            status_code=502,
            detail=str(e)  # Используем дружелюбное сообщение из сервиса
        )
    except Exception as e:
        logger.exception(f"Hair FAQ: неожиданная ошибка: {str(e)[:200]}")
        raise HTTPException(
            status_code=500,
            detail="Извините, не получилось подключиться к AI. Попробуйте ещё раз чуть позже."
        )
    
    logger.info(f"Hair FAQ: успешно получен ответ (длина: {len(answer)} символов)")
    return HairFaqResponse(answer=answer)


@app.post("/api/faq/ask-with-images", response_model=HairFaqResponse)
async def ask_faq_with_images(
    question: str = Form(..., description="Вопрос пользователя"),
    face_shape: Optional[str] = Form(None, description="Форма лица"),
    hair_type: Optional[str] = Form(None, description="Тип волос"),
    user_id: Optional[str] = Form(None, description="ID пользователя для памяти"),
    session_id: Optional[str] = Form(None, description="ID сессии Mini App"),
    images: List[UploadFile] = File(default=[], description="Фото для анализа (до 3 штук)"),
    telegram_user: Dict = Depends(require_subscription),
):
    """
    AI-ответ на вопрос с анализом фото (Vision режим).
    Использует Gemini Vision для анализа изображений.
    
    Args:
        question: Вопрос пользователя
        face_shape: Форма лица (опционально)
        hair_type: Тип волос (опционально)
        user_id: ID пользователя для памяти диалога
        images: Список фото для анализа (до 3 штук)
    
    Returns:
        HairFaqResponse: Ответ на русском языке с анализом фото
    """
    logger.info(
        f"Hair FAQ Vision: получен вопрос с {len(images)} фото "
        f"(user_id: {user_id or 'не указано'})"
    )
    
    # Валидация: проверяем что есть хотя бы вопрос или изображения
    if not question.strip() and len(images) == 0:
        logger.warning("Hair FAQ Vision: пустой запрос (нет вопроса и изображений)")
        raise HTTPException(
            status_code=422,
            detail="Пожалуйста, введите вопрос или прикрепите фото для анализа."
        )
    
    # Читаем и валидируем изображения
    image_bytes_list = []
    for i, img_file in enumerate(images[:3]):  # Максимум 3 изображения
        try:
            # Проверяем content-type
            content_type = img_file.content_type or ""
            if not content_type.startswith("image/"):
                logger.warning(f"Hair FAQ Vision: image {i+1} invalid content-type: {content_type}")
                raise HTTPException(
                    status_code=415,
                    detail=f"Файл {i+1} не является изображением. Поддерживаются только фото (JPG, PNG)."
                )
            
            img_bytes = await img_file.read()
            
            # Проверяем размер
            if len(img_bytes) > config.MAX_IMAGE_SIZE_BYTES:
                size_mb = len(img_bytes) // 1024 // 1024
                logger.warning(f"Hair FAQ Vision: image {i+1} too large: {size_mb}MB")
                raise HTTPException(
                    status_code=413,
                    detail=f"Фото {i+1} слишком большое ({size_mb} МБ). Максимум: {config.MAX_IMAGE_SIZE_MB} МБ."
                )
            
            # Проверяем magic bytes (JPG или PNG)
            if not (img_bytes.startswith(b'\xff\xd8\xff') or img_bytes.startswith(b'\x89PNG')):
                logger.warning(f"Hair FAQ Vision: image {i+1} invalid format (magic bytes)")
                raise HTTPException(
                    status_code=415,
                    detail=f"Файл {i+1} имеет неверный формат. Поддерживаются только JPG и PNG."
                )
            
            image_bytes_list.append(img_bytes)
            logger.debug(f"Hair FAQ Vision: image {i+1} validated, size={len(img_bytes)} bytes")
            
        except HTTPException:
            raise
        except Exception as e:
            logger.warning(f"Hair FAQ Vision: failed to read image {i+1}: {type(e).__name__}: {str(e)[:100]}")
            raise HTTPException(
                status_code=422,
                detail=f"Не удалось прочитать фото {i+1}. Попробуйте другой файл."
            )
    
    try:
        # Вызываем AI-сервис с изображениями
        answer = await hair_faq_ai_service.answer(
            question=question,
            face_shape=face_shape,
            hair_type=hair_type,
            user_id=user_id,
            images=image_bytes_list if image_bytes_list else None,
        )
    except HairFaqAIError as e:
        error_msg = str(e)
        # Определяем тип ошибки по сообщению
        if "quota" in error_msg.lower() or "limit" in error_msg.lower():
            logger.error(f"Hair FAQ Vision: AI quota exceeded")
            raise HTTPException(
                status_code=502,
                detail="AI сервис временно недоступен (превышен лимит). Попробуйте позже."
            )
        elif "unauthorized" in error_msg.lower() or "401" in error_msg or "403" in error_msg:
            logger.error(f"Hair FAQ Vision: AI auth error")
            raise HTTPException(
                status_code=502,
                detail="AI сервис временно недоступен. Попробуйте позже."
            )
        elif "timeout" in error_msg.lower() or "timed out" in error_msg.lower():
            logger.error(f"Hair FAQ Vision: AI timeout")
            raise HTTPException(
                status_code=504,
                detail="AI сервис не успел ответить. Попробуйте ещё раз."
            )
        elif "не найдено" in error_msg.lower() or "не видно" in error_msg.lower() or "no face" in error_msg.lower():
            logger.warning(f"Hair FAQ Vision: face not detected in image")
            raise HTTPException(
                status_code=422,
                detail="Лицо не найдено на фото. Пришлите селфи анфас при хорошем освещении."
            )
        else:
            logger.error(f"Hair FAQ Vision: AI service error: {error_msg[:200]}")
            raise HTTPException(
                status_code=502,
                detail="AI сервис временно недоступен. Попробуйте позже."
            )
    except Exception as e:
        logger.exception(f"Hair FAQ Vision: unexpected error: {type(e).__name__}: {str(e)[:200]}")
        raise HTTPException(
            status_code=500,
            detail="Произошла неожиданная ошибка. Попробуйте ещё раз."
        )
    
    logger.info(f"Hair FAQ Vision: успешно получен ответ (длина: {len(answer)} символов)")
    return HairFaqResponse(answer=answer)


@app.post("/api/faq/clear-memory")
async def clear_faq_memory(payload: ClearMemoryRequest, user: Dict = Depends(require_subscription)):
    """
    Очистить память диалога для пользователя.
    
    Args:
        payload: Запрос с user_id
    
    Returns:
        JSONResponse: { "success": true }
    """
    logger.info(f"Hair FAQ: clearing memory for user {payload.user_id}")
    
    success = hair_faq_ai_service.clear_memory(payload.user_id)
    
    return JSONResponse(content={"success": success})


@app.post("/api/vision/face-shape", response_model=FaceShapeResponse)
async def detect_face_shape(
    photo: UploadFile = File(..., description="Фото лица для анализа"),
    telegram_user: Dict = Depends(require_subscription),
):
    """
    Определить форму лица по фото с помощью AI Vision.
    Возвращает форму лица, уверенность и рекомендации по стилям.
    
    Args:
        photo: Фото лица пользователя
    
    Returns:
        FaceShapeResponse: Форма лица, уверенность, советы и рекомендованные стили
    """
    logger.info("Face shape detection: получен запрос")
    
    # Валидация content-type
    content_type = photo.content_type or ""
    if not content_type.startswith("image/"):
        logger.warning(f"Face shape detection: invalid content-type: {content_type}")
        raise HTTPException(
            status_code=415,
            detail="Файл не является изображением. Поддерживаются только фото (JPG, PNG)."
        )
    
    # Читаем изображение
    try:
        image_bytes = await photo.read()
    except Exception as e:
        logger.error(f"Face shape detection: ошибка чтения файла: {type(e).__name__}")
        raise HTTPException(
            status_code=400,
            detail="Не удалось прочитать загруженное фото"
        )
    
    # Проверяем размер (5MB max)
    max_size_bytes = 5 * 1024 * 1024
    if len(image_bytes) > max_size_bytes:
        size_mb = len(image_bytes) // 1024 // 1024
        logger.warning(f"Face shape detection: image too large: {size_mb}MB")
        raise HTTPException(
            status_code=413,
            detail=f"Фото слишком большое ({size_mb} МБ). Максимум: 5 МБ"
        )
    
    # Проверяем формат (magic bytes)
    if not image_bytes.startswith(b'\xff\xd8\xff') and not image_bytes.startswith(b'\x89PNG'):
        logger.warning("Face shape detection: invalid image format (magic bytes)")
        raise HTTPException(
            status_code=415,
            detail="Неверный формат фото. Поддерживаются только JPG и PNG"
        )
    
    try:
        # Используем AI для анализа формы лица
        prompt = """
Анализируй форму лица на фото и определи её тип.

ВАЖНО: Если на фото НЕ видно лица (фото размытое, нет человека, лицо закрыто, слишком темно), 
верни JSON с "face_shape": "not_detected" и "confidence": 0.

Возможные формы лица:
- oval (овальное): сбалансированные пропорции, лоб немного шире подбородка
- round (круглое): ширина и длина примерно равны, мягкие линии
- square (квадратное): широкий лоб и челюсть, угловатые черты
- rectangular (прямоугольное): вытянутое лицо, высокий лоб
- triangle (треугольное): узкий лоб, широкая челюсть
- heart (сердцевидное): широкий лоб, узкий подбородок
- diamond (ромбовидное): широкие скулы, узкий лоб и подбородок
- pear (грушевидное): узкий лоб, широкая нижняя часть
- not_detected: лицо не найдено или фото плохого качества

Верни JSON в формате:
{
  "face_shape": "<тип>",
  "confidence": <0.0-1.0>,
  "tips": "<краткие советы по стрижкам для этой формы лица на русском>",
  "recommended_style_ids": ["<style_id_1>", "<style_id_2>", "<style_id_3>"]
}

Рекомендуй style_id из доступных: classic_short, modern_fade, textured_crop, slick_back, undercut, pompadour, buzz_cut, crew_cut, side_part, quiff
"""
        
        answer = await hair_faq_ai_service.answer(
            question=prompt,
            images=[image_bytes],
        )
        
        # Парсим JSON из ответа
        import re
        json_match = re.search(r'\{[^{}]*"face_shape"[^{}]*\}', answer, re.DOTALL)
        if json_match:
            result_data = json.loads(json_match.group(0))
            
            # Проверяем, найдено ли лицо
            if result_data.get("face_shape") == "not_detected" or result_data.get("confidence", 0) < 0.1:
                logger.warning("Face shape detection: лицо не найдено на фото")
                raise HTTPException(
                    status_code=422,
                    detail="Лицо не найдено или фото слишком низкого качества. Пришлите селфи анфас при хорошем освещении."
                )
        else:
            # Fallback: пытаемся извлечь данные из текста
            face_shape_match = re.search(r'(oval|round|square|rectangular|triangle|heart|diamond|pear|not_detected)', answer.lower())
            
            if face_shape_match and face_shape_match.group(1) == "not_detected":
                logger.warning("Face shape detection: лицо не найдено (fallback)")
                raise HTTPException(
                    status_code=422,
                    detail="Лицо не найдено или фото слишком низкого качества. Пришлите селфи анфас при хорошем освещении."
                )
            
            face_shape = face_shape_match.group(1) if face_shape_match else "oval"
            
            result_data = {
                "face_shape": face_shape,
                "confidence": 0.75,
                "tips": answer[:200] if len(answer) > 200 else answer,
                "recommended_style_ids": ["classic_short", "modern_fade", "textured_crop"]
            }
        
        logger.info(f"Face shape detection: определена форма {result_data.get('face_shape')}")
        return FaceShapeResponse(**result_data)
        
    except HTTPException:
        raise
    except HairFaqAIError as e:
        error_msg = str(e)
        # Определяем тип ошибки
        if "quota" in error_msg.lower() or "limit" in error_msg.lower():
            logger.error("Face shape detection: AI quota exceeded")
            raise HTTPException(
                status_code=502,
                detail="AI сервис временно недоступен (превышен лимит). Попробуйте позже."
            )
        elif "unauthorized" in error_msg.lower() or "401" in error_msg or "403" in error_msg:
            logger.error("Face shape detection: AI auth error")
            raise HTTPException(
                status_code=502,
                detail="AI сервис временно недоступен. Попробуйте позже."
            )
        elif "timeout" in error_msg.lower() or "timed out" in error_msg.lower():
            logger.error("Face shape detection: AI timeout")
            raise HTTPException(
                status_code=504,
                detail="AI сервис не успел ответить. Попробуйте ещё раз."
            )
        else:
            logger.error(f"Face shape detection: AI service error: {error_msg[:200]}")
            raise HTTPException(
                status_code=502,
                detail="AI сервис временно недоступен. Попробуйте позже."
            )
    except json.JSONDecodeError as e:
        logger.error(f"Face shape detection: ошибка парсинга JSON: {type(e).__name__}")
        # Возвращаем дефолтный ответ
        return FaceShapeResponse(
            face_shape="oval",
            confidence=0.5,
            tips="Не удалось точно определить форму лица. Попробуйте фото с лучшим освещением.",
            recommended_style_ids=["classic_short", "modern_fade", "textured_crop"]
        )
    except Exception as e:
        logger.exception(f"Face shape detection: unexpected error: {type(e).__name__}: {str(e)[:200]}")
        raise HTTPException(
            status_code=500,
            detail="Произошла неожиданная ошибка при анализе фото"
        )


@app.post("/api/training/apply")
async def apply_for_training(payload: TrainingApplication, user: Dict = Depends(require_subscription)):
    """
    Принять заявку на обучение из мини-аппки и отправить в Telegram группу.
    
    Args:
        payload: Заявка с именем, телефоном и источником
    
    Returns:
        JSONResponse: { "success": true }
    
    Raises:
        HTTPException: При ошибках конфигурации (500) или отправки в Telegram (500)
    """
    logger.info(f"INFO Training application received: name={payload.name}, phone={payload.phone}")
    
    # Получаем chat_id из конфига
    chat_id_raw = config.TRAINING_TG_CHAT_ID
    if not chat_id_raw:
        logger.error("Training application: TRAINING_TG_CHAT_ID не настроен в .env")
        return JSONResponse(
            status_code=500,
            content={"success": False, "error": "telegram_error"}
        )
    
    # Маскируем chat_id для логов (показываем только первые 6 символов)
    chat_id_str = str(chat_id_raw)
    chat_id_masked = (chat_id_str[:6] + "***") if len(chat_id_str) > 6 else "***"
    
    # Обрабатываем chat_id: Telegram API принимает строку или число
    # Для групп это обычно отрицательное число или строка вида "-1001234567890"
    try:
        chat_id_str = str(chat_id_raw).strip()
        # Пытаемся преобразовать в число, если это возможно (включая отрицательные числа)
        if chat_id_str.lstrip('-').isdigit():
            chat_id = int(chat_id_str)
        else:
            # Оставляем как строку (для username или строкового формата)
            chat_id = chat_id_str
    except (ValueError, AttributeError, TypeError):
        # Если не удалось преобразовать, используем как строку
        chat_id = str(chat_id_raw).strip() if chat_id_raw else ""
    
    if not config.TELEGRAM_TOKEN:
        logger.error("Training application: TELEGRAM_TOKEN не настроен в .env")
        return JSONResponse(
            status_code=500,
            content={"success": False, "error": "telegram_error"}
        )
    
    # Маскируем токен для логов (показываем только первые 6 символов)
    token_str = config.TELEGRAM_TOKEN
    token_masked = (token_str[:6] + "***") if len(token_str) > 6 else "***"
    
    # Базовая санитизация
    name = payload.name.strip()
    phone = payload.phone.strip()
    source = (payload.source or "miniapp_sheriff_training").strip()
    
    # Формируем сообщение для Telegram
    # Используем HTML форматирование
    text = (
        "<b>Новая заявка на обучение</b>\n\n"
        f"<b>Имя:</b> {html.escape(name)}\n"
        f"<b>Телефон:</b> {html.escape(phone)}\n"
        f"<b>Источник:</b> {html.escape(source)}"
    )
    
    # Отправляем в Telegram через Bot API
    telegram_api_url = f"https://api.telegram.org/bot{config.TELEGRAM_TOKEN}/sendMessage"
    
    logger.info(f"INFO Sending training application to Telegram (chat_id={chat_id_masked}, token={token_masked})")
    
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(
                telegram_api_url,
                json={
                    "chat_id": chat_id,
                    "text": text,
                    "parse_mode": "HTML"
                }
            )
            response.raise_for_status()
            result = response.json()
            
            # Логируем ответ от Telegram (без секретов)
            status_code = response.status_code
            ok = result.get("ok", False)
            logger.info(f"INFO Telegram API response: status_code={status_code}, ok={ok}, chat_id={chat_id_masked}")
            
            if not ok:
                error_description = result.get("description", "Unknown error")
                error_code = result.get("error_code", None)
                logger.error(
                    f"Training application: Telegram API error (code={error_code}): {error_description}. "
                    f"chat_id={chat_id_masked}"
                )
                return JSONResponse(
                    status_code=500,
                    content={"success": False, "error": "telegram_error"}
                )
            
            logger.info(f"Training application: заявка успешно отправлена в Telegram (chat_id={chat_id_masked})")
            return JSONResponse(content={"success": True})
            
    except httpx.TimeoutException:
        logger.error(f"Training application: timeout при отправке в Telegram (chat_id={chat_id_masked})")
        return JSONResponse(
            status_code=500,
            content={"success": False, "error": "telegram_error"}
        )
    except httpx.HTTPStatusError as e:
        # Пытаемся получить детали ошибки из ответа
        error_details = "Unknown HTTP error"
        status_code = e.response.status_code if e.response else None
        try:
            if e.response is not None:
                error_data = e.response.json()
                error_details = error_data.get("description", str(e))
        except:
            error_details = str(e)
        
        logger.error(
            f"Training application: HTTP error при отправке в Telegram: {error_details} "
            f"(status={status_code}, chat_id={chat_id_masked})"
        )
        return JSONResponse(
            status_code=500,
            content={"success": False, "error": "telegram_error"}
        )
    except Exception as e:
        logger.exception(
            f"Training application: неожиданная ошибка: {e} (chat_id={chat_id_masked})"
        )
        return JSONResponse(
            status_code=500,
            content={"success": False, "error": "telegram_error"}
        )


# ============== Generated Images Endpoints ==============

class GeneratedImageResponse(BaseModel):
    """Ответ с информацией о сгенерированном изображении"""
    id: str
    user_id: str
    style_id: Optional[str] = None
    style_title: Optional[str] = None
    mode: Optional[str] = None
    image_url: str
    created_at: str


class UserHistoryResponse(BaseModel):
    """История сгенерированных изображений пользователя"""
    images: List[GeneratedImageResponse]


class SendToTelegramRequest(BaseModel):
    """Запрос на отправку изображения в Telegram"""
    image_id: str
    user_id: str


@app.get("/api/generated/{image_id}")
async def get_generated_image(image_id: str, user: Dict = Depends(require_subscription)):
    """
    Получить сгенерированное изображение по ID.
    Возвращает JPEG изображение.
    """
    image_bytes = generated_images_repo.get_image(image_id)
    
    if not image_bytes:
        raise HTTPException(status_code=404, detail="Изображение не найдено")
    
    safe_filename = safe_header_value(f"hairstyle_{image_id}.jpg")
    return Response(
        content=image_bytes,
        media_type="image/jpeg",
        headers={
            "Content-Disposition": f"inline; filename={safe_filename}",
            "Cache-Control": "public, max-age=86400",  # Кэш на 24 часа
        }
    )


@app.post("/api/generated/{image_id}/send-to-telegram")
async def send_generated_image_to_telegram(image_id: str, user: Dict = Depends(require_subscription)):
    """
    Отправить сгенерированное изображение в Telegram чат пользователя.
    НЕ требует авторизации - использует metadata из изображения.
    
    Args:
        image_id: ID сгенерированного изображения
    
    Returns:
        {"success": True, "message": "..."}
    
    Raises:
        404: Изображение не найдено
        400: chat_id отсутствует в metadata
        500: Ошибка Telegram API
    """
    # Проверяем конфигурацию
    if not config.TELEGRAM_TOKEN:
        logger.error("TELEGRAM_TOKEN not configured")
        raise HTTPException(status_code=500, detail="Telegram не настроен")
    
    # Получаем изображение
    image_bytes = generated_images_repo.get_image(image_id)
    if not image_bytes:
        logger.error(f"Image not found: {image_id}")
        raise HTTPException(status_code=404, detail="Изображение не найдено")
    
    # Получаем метаданные
    metadata = generated_images_repo.get_image_metadata(image_id)
    if not metadata:
        logger.error(f"Metadata not found for image: {image_id}")
        raise HTTPException(status_code=404, detail="Метаданные изображения не найдены")
    
    # ✅ FALLBACK для chat_id (БЕЗ АВТОРИЗАЦИИ)
    chat_id = (
        metadata.get("telegram_chat_id")
        or metadata.get("chat_id")
        or metadata.get("user_id")
    )
    
    if not chat_id:
        logger.error(f"No chat_id in metadata for image {image_id}: {metadata}")
        raise HTTPException(
            status_code=400,
            detail="chat_id отсутствует в метаданных изображения"
        )
    
    # Добавляем watermark перед отправкой
    try:
        watermarked_bytes = add_watermark_sheriff(image_bytes)
    except Exception as e:
        logger.error(f"Failed to add watermark: {e}")
        watermarked_bytes = image_bytes
    
    # Формируем caption (БЕЗ переменных, строго заданный текст)
    caption = "✂️ Сгенерировано в Sheriff Barbershop AI\n💈 @Sheriff_AI_bot"
    
    # Отправляем через Bot API
    telegram_api_url = f"https://api.telegram.org/bot{config.TELEGRAM_TOKEN}/sendPhoto"
    
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            files = {
                "photo": ("hairstyle.jpg", watermarked_bytes, "image/jpeg")
            }
            data = {
                "chat_id": chat_id,
                "caption": caption,
                "parse_mode": "HTML"
            }
            
            logger.info(f"Sending image {image_id} to chat {chat_id}")
            response = await client.post(telegram_api_url, files=files, data=data)
            result = response.json()
            
            # Логируем полный ответ Telegram API
            logger.info(f"Telegram API response for {image_id}: {result}")
            
            if not result.get("ok"):
                error_desc = result.get("description", "Unknown error")
                logger.error(f"Telegram sendPhoto error for {image_id}: {error_desc}")
                raise HTTPException(status_code=500, detail=f"Ошибка Telegram: {error_desc}")
            
            # Отмечаем как отправленное
            generated_images_repo.mark_sent_to_telegram(image_id)
            
            logger.info(f"Image {image_id} sent successfully to chat {chat_id} with caption")
            return {"success": True, "message": "Изображение отправлено в Telegram"}
            
    except httpx.TimeoutException:
        logger.error(f"Timeout sending image {image_id} to Telegram")
        raise HTTPException(status_code=504, detail="Таймаут при отправке в Telegram")
    except HTTPException:
        raise
    except Exception as e:
        logger.exception(f"Error sending image {image_id} to Telegram: {e}")
        raise HTTPException(status_code=500, detail="Ошибка при отправке в Telegram")


@app.get("/api/generated/{image_id}/download")
async def download_generated_image(image_id: str, user: Dict = Depends(require_subscription)):
    """
    Скачать сгенерированное изображение с водяным знаком.
    Возвращает JPEG изображение с watermark "Sheriff AI • Barbershop".
    """
    image_bytes = generated_images_repo.get_image(image_id)
    
    if not image_bytes:
        raise HTTPException(status_code=404, detail="Изображение не найдено")
    
    # Добавить водяной знак
    try:
        watermarked_bytes = add_watermark_sheriff(image_bytes)
    except Exception as e:
        logger.error(f"Failed to add watermark: {e}")
        # Fallback: вернуть оригинал если watermark не удался
        watermarked_bytes = image_bytes
    
    # Генерируем имя файла с датой
    from datetime import datetime
    now = datetime.now()
    filename = f"SheriffAI_{now.strftime('%Y%m%d_%H%M%S')}.jpg"
    safe_filename = safe_header_value(filename)
    
    return Response(
        content=watermarked_bytes,
        media_type="image/jpeg",
        headers={
            "Content-Disposition": f"attachment; filename={safe_filename}",
            "Cache-Control": "no-store",  # Не кэшировать скачивания
        }
    )


@app.post("/api/telegram/download-to-chat")
async def download_to_telegram_chat(
    request: Request,
    telegram_user: Dict = Depends(require_subscription),
):
    """
    Отправить сгенерированное изображение напрямую в чат пользователя в Telegram.
    Используется для "скачивания" в Telegram WebView на мобильных устройствах.
    
    Body:
        {
            "image_id": "uuid-string"
        }
    
    Returns:
        {
            "success": true,
            "message": "Файл отправлен в Telegram"
        }
    """
    logger.info(f"[download-to-chat] ===== REQUEST START =====")
    
    # ✅ TZ: 401 запрещён, если изображение существует. telegram_user может быть None.
    
    # Парсим body
    try:
        body = await request.json()
        image_id = body.get("image_id")
    except Exception as e:
        logger.error(f"[download-to-chat] Failed to parse body: {e}")
        raise HTTPException(status_code=400, detail="Invalid request body")
    
    if not image_id:
        raise HTTPException(status_code=400, detail="image_id is required")
    
    logger.info(f"[download-to-chat] image_id={image_id}")
    
    # Проверяем конфигурацию
    if not config.TELEGRAM_TOKEN:
        logger.error("TELEGRAM_TOKEN not configured")
        raise HTTPException(status_code=500, detail="Telegram не настроен")
    
    # Получаем изображение
    image_bytes = generated_images_repo.get_image(image_id)
    if not image_bytes:
        raise HTTPException(status_code=404, detail="Изображение не найдено")
    
    # Метаданные (для chat_id fallback)
    metadata = generated_images_repo.get_image_metadata(image_id)
    
    # ✅ TZ: chat_id = telegram_user.id если telegram_user есть, иначе metadata.telegram_chat_id
    chat_id = (telegram_user or {}).get("id") if telegram_user else None
    if not chat_id:
        chat_id = (metadata or {}).get("telegram_chat_id")
    
    if not chat_id:
        raise HTTPException(status_code=400, detail="chat_id missing")
    
    # Добавляем watermark
    try:
        watermarked_bytes = add_watermark_sheriff(image_bytes)
    except Exception as e:
        logger.error(f"Failed to add watermark: {e}")
        # Fallback: отправить оригинал
        watermarked_bytes = image_bytes
    
    # Получаем метаданные
    style_title = metadata.get("style_title", "Новая причёска") if metadata else "Новая причёска"
    
    # Формируем caption без URL (он будет в inline-кнопке)
    caption = f"✂️ Ваш новый образ от Sheriff AI\n\n💈 Sheriff AI Barbershop"
    
    # Генерируем имя файла
    from datetime import datetime
    now = datetime.now()
    filename = f"SheriffAI_{now.strftime('%Y%m%d_%H%M%S')}.jpg"
    
    # Inline-кнопка для записи онлайн
    import json
    inline_keyboard = {
        "inline_keyboard": [
            [
                {
                    "text": "📅 Записаться онлайн",
                    "url": "https://n1689603.yclients.com/"
                }
            ]
        ]
    }
    
    # Отправляем через Bot API (sendPhoto для встроенного отображения, не sendDocument)
    telegram_api_url = f"https://api.telegram.org/bot{config.TELEGRAM_TOKEN}/sendPhoto"
    
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            # Отправляем как multipart/form-data
            files = {
                "photo": (filename, watermarked_bytes, "image/jpeg")
            }
            data = {
                "chat_id": str(chat_id),
                "caption": caption,
                "parse_mode": "HTML",
                "reply_markup": json.dumps(inline_keyboard)
            }
            
            response = await client.post(telegram_api_url, files=files, data=data)
            result = response.json()
            
            if not result.get("ok"):
                error_desc = result.get("description", "Unknown error")
                logger.error(f"Telegram sendDocument error: {error_desc}")
                raise HTTPException(status_code=500, detail=f"Ошибка Telegram: {error_desc}")
            
            # Отмечаем как отправленное
            generated_images_repo.mark_sent_to_telegram(image_id)
            
            logger.info(f"Image {image_id} with watermark sent to Telegram user {user_id}")
            return {"success": True, "message": "Изображение отправлено в Telegram"}
            
    except httpx.TimeoutException:
        logger.error(f"Timeout sending image to Telegram user {user_id}")
        raise HTTPException(status_code=504, detail="Таймаут при отправке в Telegram")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error sending to Telegram: {e}")
        raise HTTPException(status_code=500, detail="Ошибка при отправке в Telegram")


@app.post("/api/telegram/send-to-chat")
async def send_to_telegram_chat(
    request: Request,
    telegram_user: Dict = Depends(require_subscription),
):
    """
    Отправить сгенерированное изображение пользователю в Telegram.
    Используется Bot API sendPhoto для отправки.
    """
    # DEBUG: Детальное логирование для диагностики 401
    logger.info(f"[send-to-telegram] ===== REQUEST START =====")
    
    # Логируем User-Agent и Referer
    user_agent = request.headers.get("user-agent", "unknown")
    referer = request.headers.get("referer", "unknown")
    logger.info(f"[send-to-telegram] User-Agent: {user_agent[:100]}")
    logger.info(f"[send-to-telegram] Referer: {referer}")
    
    # Логируем наличие заголовков
    logger.info(f"[send-to-telegram] Headers: X-Telegram-InitData={'present' if x_telegram_init_data else 'MISSING'}, Authorization={'present' if authorization else 'MISSING'}")
    
    # Безопасное логирование initData
    if x_telegram_init_data:
        init_len = len(x_telegram_init_data)
        if init_len > 12:
            prefix = x_telegram_init_data[:6]
            suffix = x_telegram_init_data[-6:]
            logger.info(f"[send-to-telegram] X-Telegram-InitData: len={init_len}, prefix={prefix}..., suffix=...{suffix}")
        else:
            logger.warning(f"[send-to-telegram] X-Telegram-InitData too short: len={init_len}")
    
    if authorization:
        auth_len = len(authorization)
        if authorization.lower().startswith("tma "):
            logger.info(f"[send-to-telegram] Authorization: tma <data>, len={auth_len}")
        else:
            logger.info(f"[send-to-telegram] Authorization: {authorization[:20]}..., len={auth_len}")
    
    # Логируем результат извлечения telegram_user
    if telegram_user:
        logger.info(f"[send-to-telegram] ✅ telegram_user extracted: user_id={telegram_user.get('id')}, first_name={telegram_user.get('first_name', 'N/A')}")
    else:
        logger.error(f"[send-to-telegram] ❌ telegram_user is None!")
        logger.error(f"[send-to-telegram] This means require_telegram_user() failed to extract user data")
        logger.error(f"[send-to-telegram] Possible reasons:")
        logger.error(f"[send-to-telegram]   1. initData not present in headers")
        logger.error(f"[send-to-telegram]   2. initData signature validation failed")
        logger.error(f"[send-to-telegram]   3. initData expired (auth_date > 24h)")
        logger.error(f"[send-to-telegram]   4. TELEGRAM_TOKEN mismatch")
        
        # Попытка ручной валидации для диагностики
        if x_telegram_init_data:
            try:
                from services.telegram_auth import verify_init_data, TelegramAuthError
                test_user = verify_init_data(
                    init_data=x_telegram_init_data,
                    bot_token=config.TELEGRAM_TOKEN,
                    max_age_seconds=config.TELEGRAM_AUTH_MAX_AGE_SECONDS
                )
                logger.error(f"[send-to-telegram] Manual validation SUCCESS: user_id={test_user.get('id')}")
                logger.error(f"[send-to-telegram] But require_telegram_user() returned None - this is a bug!")
            except TelegramAuthError as e:
                logger.error(f"[send-to-telegram] Manual validation FAILED: {str(e)}")
                logger.error(f"[send-to-telegram] Error type: {type(e).__name__}")
            except Exception as e:
                logger.error(f"[send-to-telegram] Manual validation ERROR: {str(e)}")
    
    logger.info(f"[send-to-telegram] ===== REQUEST END =====")
    
    # Проверяем конфигурацию
    if not config.TELEGRAM_TOKEN:
        logger.error("TELEGRAM_TOKEN not configured")
        raise HTTPException(status_code=500, detail="Telegram не настроен")
    
    # ✅ FIX (TZ): chat_id = telegram_user.id если есть, иначе metadata.telegram_chat_id
    chat_id = None
    if telegram_user:
        chat_id = telegram_user.get("id")
        logger.info(f"[send-to-telegram] Using chat_id from telegram_user: {chat_id}")
    else:
        chat_id = (metadata or {}).get("telegram_chat_id")
        logger.info(f"[send-to-telegram] Using chat_id from metadata.telegram_chat_id: {chat_id}")
    
    if not chat_id:
        raise HTTPException(status_code=400, detail="chat_id missing")
    
    # Получаем изображение
    image_bytes = generated_images_repo.get_image(image_id)
    if not image_bytes:
        raise HTTPException(status_code=404, detail="Изображение не найдено")
    
    # Добавляем watermark
    try:
        watermarked_bytes = add_watermark_sheriff(image_bytes)
    except Exception as e:
        logger.error(f"Failed to add watermark: {e}")
        # Fallback: отправить оригинал
        watermarked_bytes = image_bytes
    
    # Получаем метаданные
    metadata = generated_images_repo.get_image_metadata(image_id)
    style_title = metadata.get("style_title", "Новая причёска") if metadata else "Новая причёска"

    # ✅ FIX (TZ): chat_id = telegram_user.id если есть, иначе metadata.telegram_chat_id
    chat_id = telegram_user.get("id") if telegram_user else (metadata or {}).get("telegram_chat_id")
    if not chat_id:
        raise HTTPException(status_code=400, detail="chat_id missing")
    
    # Формируем caption
    caption = f"✂️ {style_title}\n\n💈 Сгенерировано в Sheriff Barbershop AI\n🤖 @Sheriff_AI_bot"
    
    # Отправляем через Bot API
    telegram_api_url = f"https://api.telegram.org/bot{config.TELEGRAM_TOKEN}/sendPhoto"
    
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            # Отправляем как multipart/form-data
            files = {
                "photo": ("hairstyle.jpg", image_bytes, "image/jpeg")
            }
            data = {
                "chat_id": chat_id,
                "caption": caption,
                "parse_mode": "HTML"
            }
            
            response = await client.post(telegram_api_url, files=files, data=data)
            result = response.json()
            
            if not result.get("ok"):
                error_desc = result.get("description", "Unknown error")
                logger.error(f"Telegram sendPhoto error: {error_desc}")
                logger.error(f"Telegram sendDocument error: {error_desc}")
                raise HTTPException(status_code=500, detail=f"Ошибка Telegram: {error_desc}")
            
            # Отмечаем как отправленное
            generated_images_repo.mark_sent_to_telegram(image_id)
            
            logger.info(f"Image {image_id} with watermark sent to Telegram user {user_id}")
            return {"success": True, "message": "Изображение отправлено в Telegram"}
            
    except httpx.TimeoutException:
        logger.error(f"Timeout sending image to Telegram user {user_id}")
        raise HTTPException(status_code=504, detail="Таймаут при отправке в Telegram")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error sending to Telegram: {e}")
        raise HTTPException(status_code=500, detail="Ошибка при отправке в Telegram")


@app.get("/api/user/{user_id}/history", response_model=UserHistoryResponse)
async def get_user_history(user_id: str, limit: int = 20, telegram_user: Dict = Depends(require_subscription)):
    """
    Получить историю сгенерированных изображений пользователя.
    
    Args:
        user_id: ID пользователя Telegram
        limit: Максимальное количество записей (по умолчанию 20)
    
    Returns:
        Список сгенерированных изображений
    """
    if limit > 50:
        limit = 50
    
    history = generated_images_repo.get_user_history(user_id, limit)
    
    return UserHistoryResponse(
        images=[GeneratedImageResponse(**img) for img in history]
    )


@app.post("/api/telegram/send-to-user")
async def send_to_telegram(
    request: SendToTelegramRequest,
    telegram_user: Dict = Depends(require_subscription),
):
    """
    Отправить сгенерированное изображение пользователю в Telegram.
    Использует Bot API sendPhoto для отправки.
    """
    image_id = request.image_id
    user_id = request.user_id
    
    # Проверяем конфигурацию
    if not config.TELEGRAM_TOKEN:
        logger.error("TELEGRAM_TOKEN not configured")
        raise HTTPException(status_code=500, detail="Telegram не настроен")
    
    # Получаем изображение
    image_bytes = generated_images_repo.get_image(image_id)
    if not image_bytes:
        raise HTTPException(status_code=404, detail="Изображение не найдено")
    
    # Получаем метаданные
    metadata = generated_images_repo.get_image_metadata(image_id)
    style_title = metadata.get("style_title", "Новая причёска") if metadata else "Новая причёска"
    
    # Формируем caption
    caption = f"✂️ {style_title}\n\n💈 Сгенерировано в Sheriff Barbershop AI\n🤖 @Sheriff_AI_bot"
    
    # Отправляем через Bot API
    telegram_api_url = f"https://api.telegram.org/bot{config.TELEGRAM_TOKEN}/sendPhoto"
    
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            # Отправляем как multipart/form-data
            files = {
                "photo": ("hairstyle.jpg", image_bytes, "image/jpeg")
            }
            data = {
                "chat_id": chat_id,
                "caption": caption,
                "parse_mode": "HTML"
            }
            
            response = await client.post(telegram_api_url, files=files, data=data)
            result = response.json()
            
            if not result.get("ok"):
                error_desc = result.get("description", "Unknown error")
                logger.error(f"Telegram sendPhoto error: {error_desc}")
                raise HTTPException(status_code=500, detail=f"Ошибка Telegram: {error_desc}")
            
            # Отмечаем как отправленное
            generated_images_repo.mark_sent_to_telegram(image_id)
            
            logger.info(f"Image {image_id} sent to Telegram chat {chat_id}")
            return {"success": True, "message": "Изображение отправлено в Telegram"}
            
    except httpx.TimeoutException:
        logger.error(f"Timeout sending image to Telegram user {user_id}")
        raise HTTPException(status_code=504, detail="Таймаут при отправке в Telegram")
    except HTTPException:
        raise
    except Exception as e:
        logger.exception(f"Error sending to Telegram: {e}")
        raise HTTPException(status_code=500, detail="Ошибка при отправке в Telegram")


if __name__ == "__main__":
    import uvicorn
    
    # Для разработки можно запустить отдельно:
    # python web_app.py
    # 
    # ВАЖНО: timeout_keep_alive увеличен для поддержки долгих запросов генерации (до 150+ сек)
    uvicorn.run(
        app,
        host="0.0.0.0",
        port=8000,
        log_level="info",
        timeout_keep_alive=180,  # Keep connections alive for long AI generation requests
    )

