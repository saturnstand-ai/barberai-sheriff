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
from typing import Optional, List, Dict, Literal

from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response, JSONResponse
from pydantic import BaseModel, Field
import httpx

from config import config
from services.ai_images import ai_images_service, AIImagesError, AIImagesBadInputError
from services.hair_quiz_ai import hair_quiz_ai_service, HairQuizAIError
from services.hair_faq_ai import hair_faq_ai_service, HairFaqAIError
from services.utils import RateLimiter

logger = logging.getLogger(__name__)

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


# ============== Pydantic Models ==============

class Style(BaseModel):
    """Модель стиля причёски"""
    id: str
    title: str
    prompt_hint: str
    variants: Optional[List[str]] = None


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
    """Запрос на ответ FAQ"""
    question: str
    face_shape: Optional[FaceShape] = None
    hair_type: Optional[HairType] = None


class HairFaqResponse(BaseModel):
    """Ответ на вопрос FAQ"""
    answer: str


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


@app.get("/api/styles", response_model=StylesResponse)
async def get_styles():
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
    user_id: Optional[str] = Form(None, description="Telegram user ID для rate limiting"),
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
        custom_description: Описание причёски текстом (для custom режима или дополнение к reference)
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
            if not web_rate_limiter.is_allowed(uid):
                wait_time = web_rate_limiter.get_wait_time(uid)
                raise HTTPException(
                    status_code=429,
                    detail=f"Пожалуйста, подождите ещё {wait_time} сек. перед следующей примеркой"
                )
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
    
    logger.info(f"Processing hairstyle request: mode={detected_mode}, user={user_id or 'unknown'}")
    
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
    
    # Вызываем AI сервис в зависимости от режима
    try:
        if detected_mode == "reference":
            # Reference mode: переносим причёску с reference_photo
            result_bytes = await ai_images_service.generate_hairstyle_from_reference(
                client_image_bytes=image_bytes,
                reference_image_bytes=reference_bytes,
                extra_description=custom_description,
            )
            log_title = "reference mode"
        else:
            # Single photo mode: preset или custom
            result_bytes = await ai_images_service.generate_hairstyle_single(
                image_bytes=image_bytes,
                style_description=style_description,
                custom_description=custom_description,
                style_id=style_id,  # Передаём style_id для использования шаблонов
            )
            log_title = style_title or "custom description"
        
        logger.info(
            f"Веб-запрос: пользователь {user_id or 'unknown'} примерил причёску (режим: {detected_mode})"
        )
        
        # Возвращаем изображение (JPEG, но указываем image/jpeg для корректного MIME)
        filename = f"hairstyle_{detected_mode}_{style_id or 'custom'}.jpg"
        return Response(
            content=result_bytes,
            media_type="image/jpeg",
            headers={
                "Content-Disposition": f"inline; filename={filename}",
                "Content-Length": str(len(result_bytes))
            }
        )
        
    except AIImagesBadInputError as e:
        logger.warning(f"Bad input image (mode={detected_mode}): {e}")
        raise HTTPException(
            status_code=422,
            detail={"error_code": "bad_photo", "message": str(e)}
        )
    except AIImagesError as e:
        # Map based on error_code attribute
        error_code = getattr(e, 'error_code', 'internal_error')
        message = getattr(e, 'user_message', str(e))
        
        if error_code == "timeout":
            logger.warning(f"AI timeout (mode={detected_mode}): {message}")
            raise HTTPException(
                status_code=504,
                detail={"error_code": error_code, "message": message}
            )
        elif error_code in ["service_unavailable", "provider_unavailable", "limit_exceeded"]:
            logger.error(f"AI service error (mode={detected_mode}, code={error_code}): {message}")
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
    user_id: Optional[str] = Form(None, description="Telegram user ID для rate limiting"),
):
    """
    Примерить причёску на ДВА ракурса (фронт + профиль).
    Применяет одну и ту же стрижку к обоим фото.
    
    Args:
        front_photo: Фото клиента спереди (обязательно)
        profile_photo: Фото клиента сбоку (обязательно)
        style_id: ID выбранного стиля (для preset режима)
        custom_description: Описание причёски текстом (для custom режима)
        reference_photo: Референс-фото с желаемой причёской (для reference режима)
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
    
    logger.info(
        f"[DUAL_VIEW_DEBUG] mode={mode}, style_id={style_id}, "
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
    
    # КРИТИЧЕСКИ ВАЖНО: если reference_photo присутствует, режим ДОЛЖЕН быть reference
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
    
    # Вызываем AI сервис для двух ракурсов
    try:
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
        )
        
        logger.info(
            f"Dual view request: пользователь {user_id or 'unknown'} примерил причёску (режим: {detected_mode})"
        )
        
        # Конвертируем в base64 для JSON response
        front_base64 = base64.b64encode(front_result_bytes).decode('utf-8')
        profile_base64 = base64.b64encode(profile_result_bytes).decode('utf-8')
        
        # Возвращаем JSON с двумя изображениями
        return JSONResponse(
            content={
                "front_image_url": f"data:image/png;base64,{front_base64}",
                "profile_image_url": f"data:image/png;base64,{profile_base64}",
                "mode": detected_mode,
                "style_title": style_title or "custom"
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


@app.post("/api/hairstyle/try-base64", response_model=TryHairstyleResponse)
async def try_hairstyle_base64(
    photo: UploadFile = File(...),
    style_id: str = Form(...),
    user_id: Optional[str] = Form(None),
):
    """
    Альтернативный эндпоинт, возвращающий результат в base64
    Удобно для фронтенда, если нужен JSON response
    """
    # Весь код аналогичен try_hairstyle, но возвращаем JSON
    
    # Rate limit
    if user_id:
        try:
            uid = int(user_id)
            if not web_rate_limiter.is_allowed(uid):
                wait_time = web_rate_limiter.get_wait_time(uid)
                return TryHairstyleResponse(
                    success=False,
                    error=f"Пожалуйста, подождите ещё {wait_time} сек."
                )
        except ValueError:
            pass
    
    # Проверка стиля
    styles = load_styles()
    selected_style = next((s for s in styles if s["id"] == style_id), None)
    
    if not selected_style:
        return TryHairstyleResponse(
            success=False,
            error=f"Стиль '{style_id}' не найден"
        )
    
    # Чтение фото
    try:
        image_bytes = await photo.read()
    except Exception as e:
        return TryHairstyleResponse(
            success=False,
            error="Не удалось прочитать файл"
        )
    
    # Проверка размера
    if len(image_bytes) > config.MAX_IMAGE_SIZE_BYTES:
        return TryHairstyleResponse(
            success=False,
            error=f"Файл слишком большой. Максимум: {config.MAX_IMAGE_SIZE_MB} МБ"
        )
    
    # Обновляем rate limiter
    if user_id:
        try:
            web_rate_limiter.update(int(user_id))
        except ValueError:
            pass
    
    # AI обработка
    try:
        result_bytes = await ai_images_service.edit_hair_style(
            image_bytes=image_bytes,
            style_prompt=selected_style["prompt_hint"],
            style_title=selected_style["title"],
        )
        
        # Конвертируем в base64
        result_base64 = base64.b64encode(result_bytes).decode('utf-8')
        
        return TryHairstyleResponse(
            success=True,
            image_base64=result_base64
        )
        
    except AIImagesError as e:
        return TryHairstyleResponse(
            success=False,
            error=str(e)
        )
    except Exception as e:
        logger.exception(f"Ошибка: {e}")
        return TryHairstyleResponse(
            success=False,
            error="Произошла ошибка при обработке"
        )


@app.post("/api/booking/preview-hairstyle")
async def preview_hairstyle_for_booking(
    selfie: UploadFile = File(..., description="Фото клиента (селфи)"),
    reference: Optional[UploadFile] = File(None, description="Референс-фото с желаемой причёской"),
    custom_description: Optional[str] = Form(None, description="Дополнительное описание причёски"),
    master_id: Optional[str] = Form(None, description="ID выбранного мастера"),
    user_id: Optional[str] = Form(None, description="Telegram user ID"),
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
                detail="Не удалось прочитать файл референса"
            )
        
        # Проверяем размер
        if len(reference_bytes) > config.MAX_IMAGE_SIZE_BYTES:
            size_mb = len(reference_bytes) // 1024 // 1024
            raise HTTPException(
                status_code=413,
                detail=f"Референс слишком большой ({size_mb} МБ). Максимум: {config.MAX_IMAGE_SIZE_MB} МБ"
            )
        
        # Проверяем формат
        if not reference_bytes.startswith(b'\xff\xd8\xff') and not reference_bytes.startswith(b'\x89PNG'):
            raise HTTPException(
                status_code=400,
                detail="Неверный формат референса. Поддерживаются только JPG и PNG"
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
        return Response(
            content=result_bytes,
            media_type="image/png",
            headers={
                "Content-Disposition": f"inline; filename=booking_preview_{user_id or 'guest'}.png"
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
async def api_hair_quiz_suggest(payload: HairQuizAnswers):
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
async def ask_faq(payload: HairFaqRequest):
    """
    AI-ответ на вопрос пользователя о стрижках и уходе.
    Использует Gemini для текстовых консультаций.
    
    Args:
        payload: Запрос с вопросом и опциональными параметрами (face_shape, hair_type)
    
    Returns:
        HairFaqResponse: Ответ на русском языке
    
    Raises:
        HTTPException: При ошибках AI-сервиса (502) или валидации (422)
    """
    logger.info(
        f"Hair FAQ: получен вопрос (face_shape: {payload.face_shape or 'не указано'}, "
        f"hair_type: {payload.hair_type or 'не указано'})"
    )
    
    try:
        # Вызываем AI-сервис
        answer = await hair_faq_ai_service.answer(
            question=payload.question,
            face_shape=payload.face_shape,
            hair_type=payload.hair_type,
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


@app.post("/api/training/apply")
async def apply_for_training(payload: TrainingApplication):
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

