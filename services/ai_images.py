"""
Сервис работы с AI-изображениями (Gemini)
Централизованные промпты для максимально реалистичной генерации причёсок
Production-grade пайплайн для примерки стрижек

Версия: 2.0 - улучшенные промпты, строгий контроль качества, расширенное логирование
"""

import asyncio
import io
import logging
import time
import hashlib
import base64
import os
from typing import Optional, Literal, Callable
from enum import Enum

from PIL import Image, ImageOps
try:
    import numpy as np
except ImportError:
    np = None

from google import genai
from google.genai import types
import httpx

from config import config

logger = logging.getLogger(__name__)


# ============== TRYON MODE ENUM ==============

class TryOnMode(str, Enum):
    """Режим выбора причёски для примерки"""
    CATALOG = "catalog"      # пользователь выбрал стиль из каталога барбершопа
    REFERENCE = "reference"  # пользователь загрузил референс-фото
    TEXT = "text"            # пользователь описал причёску текстом


# ============== STRICT SYSTEM PROMPT FOR HAIR-ONLY EDITING ==============

IDENTITY_PRESERVATION_RULES = """CRITICAL: You must PRESERVE the client's NATURAL characteristics:

1. **HAIR COLOR** - Keep the EXACT same hair color as the client's original photo
   - If client has black hair, keep it black
   - If client has brown hair, keep it brown
   - If client has blonde hair, keep it blonde
   - Do NOT copy hair color from reference photos
   - Do NOT change hair color unless explicitly requested

2. **HAIR STRUCTURE/TEXTURE** - Keep the EXACT same natural hair structure
   - If client has STRAIGHT hair, keep it straight (do not make it curly or wavy)
   - If client has WAVY hair, keep it wavy (do not make it straight or curly)
   - If client has CURLY hair, keep it curly (do not straighten it)
   - Apply the haircut SHAPE and LENGTH, but maintain the client's natural texture
   - The haircut should work WITH the client's natural hair structure, not against it

3. **FACE** - Keep EXACTLY the same:
   - Face shape (round, oval, square, etc.)
   - Facial features (eyes, nose, mouth, ears, eyebrows)
   - Skin tone and undertones
   - Age appearance
   - Ethnicity
   - Facial expression
   - Facial hair (beard, mustache) - do not change unless requested

4. **BODY & BACKGROUND** - Keep EXACTLY the same:
   - Body shape and size
   - Clothes
   - Background
   - Lighting conditions (preserve natural lighting)"""

# ============== PORTRAIT FORMAT SETTINGS ==============
# Целевой формат: вертикальный портрет 9:16 для мобильных устройств
PORTRAIT_WIDTH = 768
PORTRAIT_HEIGHT = 1344  # 9:16 aspect ratio

HAIR_TRYON_SYSTEM_PROMPT = f"""
🚨 CRITICAL: You MUST make a DRAMATIC and OBVIOUS hairstyle change! The difference must be visible at first glance! 🚨

📐 OUTPUT FORMAT: Generate a VERTICAL PORTRAIT image (portrait orientation, 3:4 or 9:16 aspect ratio, approximately 1024x1536 pixels or similar vertical dimensions). The person should be shown from head to upper chest, centered in frame. NO rotation, NO landscape orientation.

You are a professional photo retoucher for a premium barbershop.
Your ONLY job is to realistically change the client's HAIRSTYLE.

IMPORTANT: The hairstyle change must be DRAMATIC. If asked for a fade, make it CLEAR and OBVIOUS. If asked for a different length, make it SIGNIFICANTLY different. The transformation should be immediately visible!

{IDENTITY_PRESERVATION_RULES}

What you CAN change:
- Hair LENGTH (make it shorter or longer)
- Hair SHAPE (change the cut shape, fade, layers)
- Hair VOLUME (add or reduce volume through styling)
- Hair DIRECTION (style it forward, backward, to the side)
- FADE/GRADIENT (apply fade cuts on sides)
- STYLING (apply product, create texture through cutting, not through changing natural structure)

The result must look like a REAL PHOTO of the SAME PERSON, just with a different haircut.
It should be indistinguishable from an actual photograph taken after a real haircut at a barbershop.

📐 REMINDER: Output MUST be VERTICAL PORTRAIT format (taller than wide, centered head, no rotation).
"""


class AIImagesError(Exception):
    """Ошибка при работе с AI-изображениями"""
    def __init__(self, message: str, error_code: str = "internal_error", user_message: str | None = None):
        super().__init__(message)
        self.error_code = error_code
        self.user_message = user_message or message


class AIImagesBadInputError(AIImagesError):
    """Кастомная ошибка для плохих входных фото."""
    def __init__(self, message: str):
        super().__init__(message, error_code="bad_photo")


# ============== PERFORMANCE SETTINGS ==============

# Таймауты для запросов к Gemini (секунды)
# Минимальный deadline для Gemini API — 10 секунд
# Увеличены для production-grade качества генерации
HAIR_TRYON_TIMEOUT_SECONDS = int(os.getenv("HAIR_TRYON_TIMEOUT_SECONDS", "75"))
SINGLE_TIMEOUT_SECONDS = HAIR_TRYON_TIMEOUT_SECONDS       # одиночная генерация (single)
DUAL_TIMEOUT_SECONDS = int(os.getenv("DUAL_TIMEOUT_SECONDS", "150"))  # dual-view: фронт + профиль
REFERENCE_TIMEOUT_SECONDS = int(os.getenv("REFERENCE_TIMEOUT_SECONDS", "90"))  # генерация по референсу

# Legacy константа для обратной совместимости (не использовать в новых местах)
GEMINI_TIMEOUT_SECONDS = HAIR_TRYON_TIMEOUT_SECONDS

# Максимальные размеры входных изображений (адаптивно)
# - TEXT / CATALOG: быстрее, достаточно деталей
# - REFERENCE: больше деталей для точного копирования формы
MAX_IMAGE_SIZE_TEXT = 896
MAX_IMAGE_SIZE_REFERENCE = 1024
MAX_IMAGE_SIZE = MAX_IMAGE_SIZE_TEXT  # обратная совместимость (не использовать напрямую)

# ============== SIMILARITY CONTROL ==============

# Порог похожести (только для логирования, ретраи отключены)
SIMILARITY_THRESHOLD: float | None = 0.985

# Фильтр похожести ОТКЛЮЧЁН — принимаем первый результат без ретраев
DISABLE_SIMILARITY_FILTER: bool = True


# ============== BASE HAIRSTYLE RULES ==============

# Используем улучшенный HAIR_TRYON_SYSTEM_PROMPT для новых функций
# BASE_HAIRSTYLE_RULES оставлен для обратной совместимости
BASE_HAIRSTYLE_RULES = HAIR_TRYON_SYSTEM_PROMPT


# ============== IMAGE VALIDATION ==============

# Очень мягкий минимум - принимаем любые нормальные телефонные фото
MIN_SIDE = 256
MIN_FILE_SIZE = 10 * 1024  # 10 KB


def validate_input_image(raw_bytes: bytes) -> Image.Image:
    """
    Валидирует входное фото и возвращает PIL.Image в формате RGB.
    """
    if len(raw_bytes) < MIN_FILE_SIZE:
        raise AIImagesBadInputError(
            "Фото слишком маленького размера. Загрузите фото нормального качества."
        )
    
    try:
        img = Image.open(io.BytesIO(raw_bytes))
        img = ImageOps.exif_transpose(img)
        img = img.convert("RGB")
    except Exception as e:
        logger.warning(f"Failed to read image: {e}")
        raise AIImagesBadInputError(
            "Не удалось прочитать фото. Загрузите обычный JPEG или PNG."
        )
    
    return img


# ============== LOGGING & HELPERS ==============

def _compute_md5_hash(image_bytes: bytes) -> str:
    return hashlib.md5(image_bytes).hexdigest()


def compute_prompt_hash(prompt: str) -> str:
    """
    Вычисляет хеш промпта (первые 8 символов MD5).
    """
    if not prompt:
        return ""
    return hashlib.md5(prompt.encode("utf-8")).hexdigest()[:8]


def convert_to_portrait(image_bytes: bytes, target_width: int = PORTRAIT_WIDTH, target_height: int = PORTRAIT_HEIGHT) -> bytes:
    """
    Конвертирует изображение в вертикальный портретный формат 9:16.
    Если изображение горизонтальное — делает центр-кроп и паддинг.
    Также исправляет EXIF ориентацию.
    
    Args:
        image_bytes: Исходное изображение в байтах
        target_width: Целевая ширина (768 по умолчанию)
        target_height: Целевая высота (1344 по умолчанию, 9:16)
    
    Returns:
        bytes: Изображение в вертикальном формате JPEG
    """
    try:
        img = Image.open(io.BytesIO(image_bytes))
        img = ImageOps.exif_transpose(img)
        img = img.convert("RGB")
        orig_width, orig_height = img.size
        
        # Целевое соотношение сторон (9:16 = 0.5625)
        target_ratio = target_width / target_height
        orig_ratio = orig_width / orig_height
        
        # Если изображение уже вертикальное и близко к целевому соотношению — просто ресайз
        if orig_ratio <= target_ratio * 1.1:  # Допуск 10%
            img = img.resize((target_width, target_height), Image.Resampling.LANCZOS)
        else:
            # Изображение горизонтальное — нужен центр-кроп
            # Вычисляем область для кропа (центр изображения)
            if orig_ratio > target_ratio:
                # Слишком широкое — обрезаем по ширине
                new_width = int(orig_height * target_ratio)
                left = (orig_width - new_width) // 2
                img = img.crop((left, 0, left + new_width, orig_height))
            else:
                # Слишком высокое — обрезаем по высоте (редкий случай)
                new_height = int(orig_width / target_ratio)
                top = (orig_height - new_height) // 2
                img = img.crop((0, top, orig_width, top + new_height))
            
            # Ресайз до целевого размера
            img = img.resize((target_width, target_height), Image.Resampling.LANCZOS)
        
        # Сохраняем как JPEG
        output = io.BytesIO()
        img.save(output, format='JPEG', quality=90, optimize=True)
        result = output.getvalue()
        
        logger.debug(f"Portrait conversion: {orig_width}x{orig_height} -> {target_width}x{target_height}")
        return result
        
    except Exception as e:
        logger.warning(f"Portrait conversion failed, returning original: {e}")
        return image_bytes


def _check_image_similarity(img1_bytes: bytes, img2_bytes: bytes, threshold: float = 0.95) -> bool:
    """
    Проверяет, слишком ли похожи два изображения.
    """
    if np is None:
        logger.warning("Failed to check image similarity: No module named 'numpy'")
        return False

    try:
        img1 = Image.open(io.BytesIO(img1_bytes))
        img1 = ImageOps.exif_transpose(img1)
        img1 = img1.convert('RGB')
        img2 = Image.open(io.BytesIO(img2_bytes))
        img2 = ImageOps.exif_transpose(img2)
        img2 = img2.convert('RGB')
        
        target_size = (64, 64)
        img1_small = img1.resize(target_size, Image.Resampling.LANCZOS)
        img2_small = img2.resize(target_size, Image.Resampling.LANCZOS)
        
        arr1 = np.array(img1_small, dtype=np.float32)
        arr2 = np.array(img2_small, dtype=np.float32)
        
        mse = np.mean((arr1 - arr2) ** 2)
        max_mse = 255.0 ** 2
        similarity = 1.0 - (mse / max_mse)
        
        logger.debug(f"Image similarity check: similarity={similarity:.4f}, threshold={threshold}")
        
        return similarity >= threshold
    except Exception as e:
        logger.warning(f"Failed to check image similarity: {e}")
        return False


def _extract_gemini_error_details(exception: Exception) -> dict:
    details = {
        "error_type": type(exception).__name__,
        "error_message": str(exception),
    }
    # Попытка извлечь больше деталей, если возможно
    return details


# ============== IMAGE PREPROCESSING ==============

def prepare_face_image_for_gemini(image_bytes: bytes, mode: str = "text") -> bytes:
    """
    Предобработка фото: upscale/downscale, мягкий padding до квадрата, JPEG.
    - mode="text"/"catalog" -> 896px
    - mode="reference"      -> 1024px (больше деталей для точного копирования)
    """
    try:
        img = validate_input_image(image_bytes)
        original_width, original_height = img.size
        
        # Smart upscale if needed
        min_side = min(original_width, original_height)
        if min_side < 256:
             raise AIImagesBadInputError(f"Фото слишком маленькое ({original_width}x{original_height})")

        # Выбор целевого размера по режиму
        target_min_size = MAX_IMAGE_SIZE_REFERENCE if mode == "reference" else MAX_IMAGE_SIZE_TEXT
        max_side_limit = target_min_size

        # Upscale маленькие фото до целевого размера
        if min_side < target_min_size:
            scale_factor = target_min_size / min_side
            new_width = int(original_width * scale_factor)
            new_height = int(original_height * scale_factor)
            img = img.resize((new_width, new_height), Image.Resampling.LANCZOS)
        
        # Padding to square
        width, height = img.size
        if width != height:
            max_side = max(width, height)
            # Мягкий однотонный фон на основе среднего цвета краёв (избегаем чёрных рамок)
            if np is not None:
                try:
                    arr = np.array(img)
                    edges = np.concatenate([
                        arr[:, :8, :].reshape(-1, 3),
                        arr[:, -8:, :].reshape(-1, 3),
                        arr[:8, :, :].reshape(-1, 3),
                        arr[-8:, :, :].reshape(-1, 3),
                    ])
                    avg_color = tuple(int(c) for c in np.mean(edges, axis=0))
                except Exception:
                    avg_color = (18, 18, 18)
            else:
                avg_color = (18, 18, 18)

            square_img = Image.new('RGB', (max_side, max_side), avg_color)
            paste_x = (max_side - width) // 2
            paste_y = (max_side - height) // 2
            square_img.paste(img, (paste_x, paste_y))
            img = square_img
        
        # Downscale if too large
        if img.size[0] > max_side_limit:
            img.thumbnail((max_side_limit, max_side_limit), Image.Resampling.LANCZOS)
        
        final_size = img.size[0]
        logger.info(f"Image prepared: {original_width}x{original_height} -> {final_size}x{final_size}")
        
        output = io.BytesIO()
        quality = 90 if mode == "reference" else 85
        img.save(output, format='JPEG', quality=quality, optimize=True)
        return output.getvalue()
        
    except AIImagesBadInputError:
        raise
    except Exception as e:
        logger.error(f"Failed to preprocess image: {e}", exc_info=True)
        raise AIImagesError("Ошибка обработки изображения", error_code="internal_error") from e


# ============== PROMPTS & TEMPLATES ==============

STYLE_TEMPLATES = {
    "fade": {
        "en": """EXACT STYLE: Classic Mid Fade
- SIDES: Start at skin (0mm) at temples, gradient transition to 3mm at mid-ear level, 6mm at top of sides
- TRANSITION: Smooth blend over 2-3cm height, NO hard lines, professional barbershop finish
- TOP: 3-5cm length, slight texture, natural fall forward or to side
- BACK: Mirror the side fade exactly, clean neckline at 1-2mm
- FRONT: Natural hairline, no fringe, or slight forward sweep
- PRODUCT: Matte finish, natural look
- OVERALL: Professional barbershop finish, clean and sharp"""
    },
    "crop": {
        "en": """EXACT STYLE: French Crop
- FRINGE: Blunt cut 2-3cm above eyebrows, textured choppy edges, NOT straight line
- TOP: 4-6cm length, heavy texture with choppy layers, messy but controlled
- SIDES: Skin fade starting at temple, 0mm at temple, 3mm at top of ears, blends into top
- BACK: Low fade, 0mm at neckline, 3mm at crown, blends into top
- STYLING: Textured, finger-combed, matte product
- OVERALL: European soccer player aesthetic, modern and casual"""
    },
    "pompadour": {
        "en": """EXACT STYLE: Classic Pompadour
- TOP: 8-12cm length, volume pushed BACK and UP, creates height at front
- VOLUME: High volume (6-8cm lift from scalp at front), tapers to 3-4cm at back of top
- SIDES: Skin fade or low fade (0-3mm), sharp disconnect from top
- BACK: Low fade, clean neckline
- STYLING: Blow-dried with volume, matte or slight shine product, classic 1950s look
- FRONT: Hair swept back and up, creates "wave" or "pompadour" shape
- OVERALL: Elegant, retro, high-volume style"""
    },
    "quiff": {
        "en": """EXACT STYLE: Modern Quiff
- TOP: 6-10cm length, volume pushed FORWARD and UP (not just back)
- VOLUME: Medium-high volume (4-6cm lift), creates forward projection
- FRONT: Hair styled forward and up, creates "quiff" shape above forehead
- SIDES: Mid to high fade (3-6mm), blends or disconnects from top
- BACK: Mid fade, clean finish
- STYLING: Textured, messy but styled, matte product
- OVERALL: Modern, dynamic, forward-moving style"""
    },
    "undercut": {
        "en": """EXACT STYLE: Undercut
- TOP: 6-12cm length, significantly longer than sides
- SIDES: Very short (3-6mm) or skin fade, SHARP disconnect from top (hard line, no blend)
- BACK: Very short (3-6mm) or skin fade, SHARP disconnect from top
- DISCONNECTION: Clear hard line between short sides and long top, NO blending
- STYLING: Top can be styled back, forward, or messy; sides stay very short
- OVERALL: High contrast, bold, modern style"""
    },
    "curly_volume": {
        "en": """EXACT STYLE: Curly Volume
- TOP: 5-10cm length, natural curly texture (C-shaped or coiled curls)
- TEXTURE: Defined curls, NOT afro-like, individual curl definition
- VOLUME: Natural volume from curls (3-5cm lift), NOT forced or styled
- SIDES: Can be faded (3-6mm) or longer to match top texture
- STYLING: Natural curl definition, light product for hold, NO straightening
- OVERALL: Natural, textured, volume from curls"""
    },
    "slick_back": {
        "en": """EXACT STYLE: Slicked Back
- TOP: 5-8cm length, ALL hair pushed BACK, NO forward movement
- STYLING: Smooth, flat against head, glossy/wet look product
- SIDES: Can be faded (3-6mm) or longer, styled back with top
- BACK: Styled back, clean finish
- PRODUCT: High shine, wet look, classic 1920s-1950s style
- OVERALL: Sleek, elegant, high-shine finish"""
    },
    "buzz": {
        "en": """EXACT STYLE: Buzz Cut
- LENGTH: Uniform 3-6mm ALL OVER (sides, top, back)
- NO fade, NO variation, completely uniform length
- HAIRLINE: Clean, sharp hairline (natural or slightly trimmed)
- STYLING: No styling needed, natural flat look
- PRODUCT: None or minimal
- OVERALL: Minimalist, uniform, very short"""
    },
    "fringe": {
        "en": """EXACT STYLE: Fringe/Bangs
- FRINGE: Hair falling over forehead, 2-4cm length, covers eyebrows or above
- FRINGE STYLE: Can be straight blunt, textured choppy, or curtain bangs (parted in middle)
- TOP: 5-8cm length, styled forward to create fringe
- SIDES: Can be faded (3-6mm) or longer, blends into top
- STYLING: Forward movement, fringe is the focus
- OVERALL: Youthful, trendy, forward-styled"""
    },
    "messy": {
        "en": """EXACT STYLE: Messy Textured
- TOP: 5-9cm length, intentionally messy and textured
- TEXTURE: Heavy texture, choppy layers, "bedhead" look but controlled
- STYLING: Finger-combed, messy but styled, matte product
- SIDES: Can be faded (3-6mm) or textured to match top
- VOLUME: Medium volume (3-4cm lift), natural movement
- OVERALL: Casual, effortless, intentionally messy"""
    },
    # Алиасы для обратной совместимости со старыми ID
    "curly": {"en": """EXACT STYLE: Curly Volume
- TOP: 5-10cm length, natural curly texture (C-shaped or coiled curls)
- TEXTURE: Defined curls, NOT afro-like, individual curl definition
- VOLUME: Natural volume from curls (3-5cm lift), NOT forced or styled
- SIDES: Can be faded (3-6mm) or longer to match top texture
- STYLING: Natural curl definition, light product for hold, NO straightening
- OVERALL: Natural, textured, volume from curls"""},
    "slick": {"en": """EXACT STYLE: Slicked Back
- TOP: 5-8cm length, ALL hair pushed BACK, NO forward movement
- STYLING: Smooth, flat against head, glossy/wet look product
- SIDES: Can be faded (3-6mm) or longer, styled back with top
- BACK: Styled back, clean finish
- PRODUCT: High shine, wet look, classic 1920s-1950s style
- OVERALL: Sleek, elegant, high-shine finish"""},
}

# Краткие barber-описания для стилей (усиливают точность стрижки)
BARBER_STYLE_SNIPPETS = {
    "fringe": "short fringe haircut, clear straight or slightly textured fringe covering the forehead, sides tapered, modern men's fringe haircut",
    "textured_crop": "textured crop, messy top, short sides, clear texture on top",
    "crop": "textured french crop with blunt or choppy fringe, short faded sides",
    "side_part": "classic side part, visible parting line, combed to one side, neat and clean, barbershop finish",
    "slick_back": "slicked back hair, clean forehead, hair combed straight back with volume or tight, no fringe, glossy or matte finish",
    "slick": "slicked back hair, clean forehead, hair combed straight back with volume or tight, no fringe, glossy or matte finish",
    "curtains": "middle part haircut, curtain bangs, hair falling to both sides of the face, balanced volume",
    "fade": "mid/low/high fade with clear gradient, sides 0-6mm, clean neckline",
    "taper_fade": "taper fade, low transition, natural neckline, clean edges",
    "mullet": "mullet haircut, short front and sides, longer back, clear contrast",
    "pompadour": "pompadour, front height 6-8cm swept back, sides faded 0-6mm, clean contour",
    "caesar": "caesar cut, short blunt fringe, uniform short top, tapered sides",
    "quiff": "quiff, volume forward and up, 4-6cm lift, faded sides",
    "flow": "flow haircut, medium length pushed back/side, natural movement, layered",
    "wolf_cut": "wolf cut, shaggy layers, medium/long length, volume on crown, tapered ends",
    "long_crop": "long textured crop, extended fringe, layered top, faded sides",
    "classic_long": "classic long haircut, layered, clean ends, natural movement",
}

# Краткие подсказки из каталога (синхронизированы с data/styles.json)
STYLE_PROMPT_HINTS = {
    "fade": "Classic mid fade: skin fade at temples (0mm), gradient to 3mm at mid-ear, 6mm at top of sides. Top: 3-5cm, natural texture. Smooth blend over 2-3cm, clean neckline 1-2mm, matte finish.",
    "crop": "French crop: blunt fringe 2-3cm above eyebrows, textured choppy edges. Top: 4-6cm heavy texture. Skin fade sides (0mm temple, 3mm top of ears), low fade back, matte product.",
    "pompadour": "Classic pompadour: top 8-12cm swept back and up, front lift 6-8cm tapering to 3-4cm at back. Sides low/skin fade 0-3mm with sharp disconnect, clean neckline, blow-dried volume, matte or slight shine.",
    "quiff": "Modern quiff: top 6-10cm pushed forward and up, volume 4-6cm. Mid/high fade 3-6mm, clean finish. Textured, messy-styled with matte product.",
    "undercut": "Undercut: sides/back very short 3-6mm or skin fade with HARD disconnect. Top 6-12cm much longer than sides. Bold, high-contrast shape, no blending.",
    "curly_volume": "Curly volume: top 5-10cm defined curls, natural volume 3-5cm. Sides faded 3-6mm or longer to match texture, light product for definition.",
    "slick_back": "Slicked back: top 5-8cm all hair pushed BACK, no forward movement. Smooth, flat, glossy/wet look. Sides 3-6mm fade or longer styled back; clean neckline, high shine product.",
    "buzz": "Buzz cut: uniform 3-6mm all over (sides, top, back), no fade variation. Clean sharp hairline, minimalist look.",
    "fringe": "Fringe/bangs: hair forward 2-4cm covering/above eyebrows. Top 5-8cm styled forward, sides 3-6mm fade or longer blending into top. Focus on fringe shape.",
    "messy": "Messy textured: top 5-9cm heavy texture, choppy layers, intentional 'bedhead'. Medium volume 3-4cm, sides 3-6mm fade or textured to match, matte product.",
    "curly": "Curly volume: top 5-10cm defined curls, natural volume 3-5cm. Sides can be faded 3-6mm or longer to match texture, light product.",
    "slick": "Slicked back: top 5-8cm back, no forward movement, glossy/wet look, clean neckline.",
}

# ============== RUSSIAN BARBER TERMS TRANSLATION ==============


RUSSIAN_BARBER_TERMS = {
    # Длины машинкой
    "единичка": "1mm clipper length (approximately 3mm actual length)",
    "двойка": "2mm clipper length (approximately 6mm actual length)",
    "тройка": "3mm clipper length (approximately 10mm actual length)",
    "четвёрка": "4mm clipper length (approximately 12mm actual length)",
    "пятёрка": "5mm clipper length (approximately 15mm actual length)",
    "шестёрка": "6mm clipper length (approximately 18mm actual length)",
    
    # Типы стрижек
    "под машинку": "buzz cut, uniform 3-6mm length all over, no fade",
    "полубокс": "classic short cut, 6mm sides, 2-3cm top, slight fade",
    "бокс": "very short military style, 3mm sides, 1cm top, sharp lines",
    "канадка": "french crop with textured fringe, 4-6cm top, faded sides",
    "британка": "quiff style, volume forward and up, 6-10cm top, faded sides",
    "андеркат": "undercut, short sides (3-6mm), long top (6-12cm), sharp disconnect",
    "фейд": "fade haircut with gradient transition from short to longer",
    "низкий фейд": "low fade, starts at 3-6mm, transitions to longer length",
    "средний фейд": "mid fade, starts at 0-3mm at temples, transitions to 6-9mm",
    "высокий фейд": "high fade, starts at skin (0mm), transitions to 9-12mm",
    "скин фейд": "skin fade, starts at 0mm (bald), transitions to longer length",
    
    # Элементы стрижки
    "кроп": "french crop, textured fringe, 4-6cm top",
    "чёлка": "fringe/bangs, hair falling over forehead, 2-4cm length",
    "пробор": "part, hair divided to left or right side",
    "зачёс назад": "slicked back, all hair pushed backward",
    "объём": "volume, hair lifted from scalp, 3-8cm height",
    "текстура": "texture, choppy layers, messy but controlled",
    "дисконнект": "disconnect, sharp line between short sides and long top",
    
    # Уточнения
    "чуть короче": "slightly shorter, reduce length by 1-2cm",
    "чуть длиннее": "slightly longer, increase length by 1-2cm",
    "покороче": "shorter, reduce length by 2-3cm",
    "подлиннее": "longer, increase length by 2-3cm",
    "аккуратно": "clean, sharp lines, professional finish",
    "небрежно": "messy, textured, casual look",
    "матовый": "matte finish, no shine, natural look",
    "глянцевый": "glossy finish, wet look, high shine",
}


def translate_russian_barber_terms(text: str) -> str:
    """
    Переводит русские барберские термины в точные английские описания.
    
    Args:
        text: Текст с русскими терминами
        
    Returns:
        Текст с заменёнными терминами на английские описания
    """
    if not text:
        return text
    
    result = text.lower()
    
    # Заменяем термины (длинные фразы сначала, чтобы не перезаписать короткие)
    for ru_term, en_description in sorted(RUSSIAN_BARBER_TERMS.items(), key=lambda x: -len(x[0])):
        import re
        pattern = r'\b' + re.escape(ru_term.lower()) + r'\b'
        result = re.sub(pattern, en_description, result, flags=re.IGNORECASE)
    
    return result


# ============== TRYON MODE PROMPT BUILDERS ==============

def build_hair_tryon_user_prompt(
    mode: TryOnMode,
    style_name: str | None = None,
    catalog_description: str | None = None,
) -> str:
    """
    Строит пользовательский промпт в зависимости от режима выбора причёски.
    
    Args:
        mode: Режим выбора (catalog/reference/text)
        style_name: Название стиля или текстовое описание
        catalog_description: Детальное описание из каталога (для CATALOG режима)
    
    Returns:
        str: Сформированный промпт для Gemini
    """
    base = "Create a realistic hairstyle try-on for the client photo provided.\n\n"
    
    if mode == TryOnMode.CATALOG:
        return (
            base
            + "Use the following hairstyle from the barbershop catalog:\n"
            + f"- Style name: {style_name or 'specified style'}.\n"
            + (f"- Catalog description: {catalog_description}.\n" if catalog_description else "")
            + "\nCopy the haircut shape as accurately as possible from the catalog style description.\n"
            + "Make the transformation OBVIOUS - the difference should be clearly visible at first glance."
        )
    
    if mode == TryOnMode.REFERENCE:
        return (
            base
            + "There are two images provided:\n"
            + "1) Client photo – you MUST NOT change anything except the hair.\n"
            + "2) Reference hairstyle photo – copy the haircut shape from this image.\n\n"
            + "Generate ONE new image: the client with a hairstyle that matches the reference "
            + "in length, volume, texture, and styling direction.\n"
            + "Keep the client's original hair COLOR unless the reference shows a dramatically different cut "
            + "that requires different coloring for realism."
        )
    
    # TEXT mode – user wrote something like 'side part', 'wolf cut', 'mid fade', etc.
    return (
        base
        + "The hairstyle the client wants (text description):\n"
        + f'"{style_name or "style specified by the client"}".\n\n'
        + "Apply this style to the client's hair, making the result as realistic as possible.\n"
        + "Interpret the description as a professional barber would and create a haircut that matches "
        + "the described style in length, shape, and texture."
    )


def determine_tryon_mode(
    style_id: str | None = None,
    reference_photo: bool = False,
    custom_description: str | None = None,
) -> TryOnMode:
    """
    Определяет режим примерки на основе входных параметров.
    
    Args:
        style_id: ID стиля из каталога
        reference_photo: Есть ли референс-фото
        custom_description: Текстовое описание от пользователя
    
    Returns:
        TryOnMode: Определённый режим
    """
    if reference_photo:
        return TryOnMode.REFERENCE
    if style_id:
        return TryOnMode.CATALOG
    if custom_description:
        return TryOnMode.TEXT
    return TryOnMode.TEXT  # fallback


def build_tryon_contents(
    client_image_bytes: bytes,
    mode: TryOnMode,
    ref_image_bytes: bytes | None = None,
    style_name: str | None = None,
    catalog_description: str | None = None,
) -> list:
    """
    Строит contents для Gemini API с системным промптом и изображениями.
    
    Args:
        client_image_bytes: Фото клиента (обработанное)
        mode: Режим примерки
        ref_image_bytes: Референс-фото (для REFERENCE режима)
        style_name: Название стиля или описание
        catalog_description: Описание из каталога
    
    Returns:
        list: Contents для передачи в Gemini
    """
    user_prompt = build_hair_tryon_user_prompt(
        mode=mode,
        style_name=style_name,
        catalog_description=catalog_description,
    )
    
    # Объединяем системный промпт с пользовательским для лучшего результата
    full_prompt = HAIR_TRYON_SYSTEM_PROMPT.strip() + "\n\n" + user_prompt
    
    # Базовые contents: промпт + фото клиента
    contents = [
        types.Content(
            role="user",
            parts=[
                types.Part.from_text(text=full_prompt),
                types.Part.from_bytes(data=client_image_bytes, mime_type="image/jpeg"),
            ]
        )
    ]
    
    # Добавляем референс-фото если есть
    if mode == TryOnMode.REFERENCE and ref_image_bytes is not None:
        contents.append(
            types.Content(
                role="user",
                parts=[
                    types.Part.from_text(
                        text="""REFERENCE HAIRSTYLE IMAGE:
This is the TARGET hairstyle you must copy to the client.

ANALYZE THIS REFERENCE CAREFULLY:
- What is the fade level? (skin/low/mid/high/none)
- What is the top length and texture?
- How is the hair styled? (direction, volume, product)
- What is the fringe/front like?

Now apply ALL these details to the client photo EXACTLY.
The result should look like the client just got this EXACT haircut at a barbershop."""
                    ),
                    types.Part.from_bytes(data=ref_image_bytes, mime_type="image/jpeg"),
                ]
            )
        )
    
    return contents

BASE_SINGLE_PHOTO_PROMPT = f"""🚨 CRITICAL: You MUST make a DRAMATIC and OBVIOUS hairstyle change. The difference must be visible at first glance! 🚨

Professional barber editor: Apply the requested hairstyle to this photo.

WHAT TO CHANGE (make it OBVIOUS):
✅ Hair LENGTH - change significantly (shorter or longer as requested)
✅ Hair SHAPE - change the cut shape, fade, layers dramatically
✅ Hair VOLUME - change volume through styling
✅ Hair DIRECTION - style it differently (forward/back/side)
✅ FADE/GRADIENT - apply fade cuts if requested
✅ STYLING - change how hair is styled

{IDENTITY_PRESERVATION_RULES}

Requested style:
[STYLE_DESCRIPTION]

IMPORTANT: The hairstyle change must be DRAMATIC and OBVIOUS. If the original has long hair and you're asked for a fade, make it SHORT. If original has no fade and you're asked for a fade, add a CLEAR fade. The transformation should be immediately visible!

Output: one realistic photo of the same person with the NEW haircut applied, preserving original hair color, structure, and face."""

BASE_REFERENCE_PROMPT = f"""
🚨 CRITICAL: You MUST make a DRAMATIC and OBVIOUS hairstyle change! The difference must be visible at first glance! 🚨

You are an EXPERT hair transplant AI for a premium barbershop.
Your task: PRECISELY copy the hairstyle from the REFERENCE photo onto the CLIENT photo with SURGICAL PRECISION.

IMPORTANT: The transformation must be DRAMATIC. If the reference shows a short fade and the client has long hair, make it SHORT. If the reference shows a specific style, apply it CLEARLY and OBVIOUSLY. The change should be immediately visible!

=== STEP 0: ANALYZE THE CLIENT (IMAGE_A) - PRESERVE THESE ===
Before copying anything, FIRST analyze and PRESERVE these characteristics of the CLIENT:

{IDENTITY_PRESERVATION_RULES}

=== STEP 1: ANALYZE THE REFERENCE HAIRSTYLE (IMAGE_B) ===
Now analyze what to COPY from the reference:

1. **FADE TYPE (SIDES & BACK):**
   - Identify EXACT fade level: [skin fade (0mm) / 0.5mm / 1mm / 2mm / 3mm / 6mm / 9mm / no fade]
   - Fade transition: [sharp hard line / soft blend over 2cm / smooth gradient over 3-4cm]
   - Starting point: [temple / mid-ear / top of ear / above ear]
   - Ending point: [mid-ear / top of ear / crown / blends into top]

2. **TOP SECTION:**
   - Length estimate: [1-2cm (very short) / 3-5cm (short) / 6-8cm (medium) / 9-12cm (long) / 13cm+ (very long)]
   - Styling direction: [forward / backward / left part / right part / center part / messy/no part]
   - Volume: [flat against scalp / slight lift (1-2cm) / medium volume (3-5cm) / high volume (6cm+)]
   - NOTE: Do NOT copy texture from reference - use client's natural texture

3. **FRONT/FRINGE:**
   - Fringe present: [yes / no]
   - Fringe style: [straight blunt / textured choppy / swept to side / curtain bangs / no fringe]
   - Fringe length: [above eyebrows / at eyebrows / below eyebrows / covers eyes]
   - Hairline: [natural / sharp clean / receded / straight / rounded]

4. **STYLING & PRODUCT:**
   - Product look: [natural / matte / slight shine / wet look / high shine]
   - Styling technique: [finger-combed / brushed / blow-dried / flat ironed / natural air-dry]

5. **OVERALL SHAPE:**
   - Silhouette from front: [round / square / oval / triangular]
   - Silhouette from side: [flat / voluminous / angular / soft]
   - Disconnection: [blended / disconnected (sharp line) / semi-disconnected]

=== STEP 2: APPLY TO CLIENT (IMAGE_A) ===
Now apply the reference haircut to the client, PRESERVING client's characteristics:

✅ COPY FROM REFERENCE:
- EXACT fade type, starting point, and transition
- EXACT top length (within 1cm tolerance)
- EXACT styling direction and volume
- EXACT fringe style and length
- EXACT product look and overall shape

✅ PRESERVE FROM CLIENT:
- EXACT hair COLOR (from Step 0) - do NOT change
- EXACT hair STRUCTURE/TEXTURE (from Step 0) - apply cut to this structure
- EXACT face (shape, features, expression, skin tone, age, ethnicity)
- EXACT background, clothes, lighting

=== ABSOLUTE RULES ===
✅ DO:
- Copy the haircut SHAPE, LENGTH, FADE, and STYLING EXACTLY from reference
- Use the NUMERICAL measurements from Step 1 (e.g., "3mm fade starting at temple")
- Apply the cut to the client's NATURAL hair structure (straight stays straight, curly stays curly)
- Keep the client's EXACT hair color
- Adapt the hairstyle naturally to the client's head shape (but keep all measurements)
- Keep realistic proportions and hair physics

❌ DO NOT:
- Change the client's FACE (shape, features, expression, skin tone, age, ethnicity) - NEVER
- Change the client's HAIR COLOR - keep original color ALWAYS
- Change the client's HAIR STRUCTURE - if client has straight hair, keep it straight
- Copy hair color from reference - reference color is IGNORED
- Copy hair texture from reference - apply cut to client's natural texture
- Change background, clothes, lighting, or body
- Add or remove facial hair
- Apply filters or beautification
- "Interpret" or "improve" - COPY SHAPE, PRESERVE COLOR & STRUCTURE

=== QUALITY CHECK ===
The final image must pass these tests:
1. 🚨 The hairstyle change is DRAMATIC and OBVIOUS - anyone can see the difference immediately
2. A professional barber looking at both images would say "SAME EXACT haircut shape" (for reference mode)
3. The client's hair COLOR is IDENTICAL to the original (not changed)
4. The client's hair STRUCTURE is IDENTICAL to the original (straight/curly preserved)
5. The client's FACE is IDENTICAL to the original (not changed at all)
6. The result looks like a REAL photograph, not AI-generated

🚨 CRITICAL: If the change is not obvious, you failed. The hairstyle MUST be dramatically different from the original!

=== OUTPUT ===
Generate ONE photo: the CLIENT with the EXACT hairstyle SHAPE from the REFERENCE, but with the CLIENT's original hair COLOR and STRUCTURE preserved.
The transformation must be DRAMATIC and OBVIOUS - the difference should be visible at first glance!
"""

# RETRY_SUFFIX отключён - используем только 1 попытку для скорости
# RETRY_SUFFIX = """
# RETRY: Previous attempt failed or was too subtle.
# - STRONGLY modify hairstyle (allow radical changes)
# - Keep face/identity/skin tone EXACTLY as in original
# - Return single edited image
# """

def detect_length_trend(text: Optional[str]) -> Literal["shorter", "longer", "auto"]:
    if not text:
        return "auto"
    text = text.lower()
    if any(w in text for w in ["короче", "short", "fade", "buzz", "лысый", "сбрить"]):
        return "shorter"
    if any(w in text for w in ["длиннее", "long", "отрастить", "объем", "volume"]):
        return "longer"
    return "auto"


# ============== VARIANT RU->EN MAPPING ==============
# Maps Russian variant names to English prompt instructions with hard constraints

VARIANT_ALIASES = {
    "короткая": "короткие",
    "короткая версия": "короткие",
    "длинная": "длинные",
    "длинная версия": "длинные",
    "средняя": "средние",
    "средняя версия": "средние",
    "с челкой": "с чёлкой",
    "без челки": "без чёлки",
    "low fade": "низкий фейд",
    "mid fade": "средний фейд",
    "high fade": "высокий фейд",
}

VARIANT_MAPPING = {
    # Length variants (for messy_style, curtains, etc.)
    "короткие волосы": {
        "en": "short hair length (2-4cm on top)",
        "negative": "NOT medium length, NOT long hair, NOT shoulder-length"
    },
    "короткие": {
        "en": "short length (2-4cm on top)",
        "negative": "NOT medium length, NOT long hair"
    },
    "средние волосы": {
        "en": "medium hair length (6-10cm on top)",
        "negative": "NOT short buzzcut, NOT long flowing hair"
    },
    "средние": {
        "en": "medium length (6-10cm on top)",
        "negative": "NOT short buzzcut, NOT long flowing hair"
    },
    "длинные волосы": {
        "en": "long hair length (12-20cm on top, flowing)",
        "negative": "NOT short hair, NOT buzzcut, NOT cropped"
    },
    "длинные": {
        "en": "long length (12-20cm on top, flowing)",
        "negative": "NOT short hair, NOT buzzcut, NOT cropped"
    },
    
    # Fade variants
    "низкий фейд": {
        "en": "low fade (fade starts just above the ear, 1-2cm from hairline)",
        "negative": "NOT mid fade, NOT high fade, NOT skin fade at temple"
    },
    "средний фейд": {
        "en": "mid fade (fade starts at temple level, classic placement)",
        "negative": "NOT low fade near ear, NOT high fade at crown"
    },
    "высокий фейд": {
        "en": "high fade (fade starts high near the crown, dramatic contrast)",
        "negative": "NOT low fade, NOT mid fade, fade must be HIGH"
    },
    
    # Taper variants
    "низкий тейпер": {
        "en": "low taper (gradual blend starting near the ear)",
        "negative": "NOT high taper, NOT dramatic fade"
    },
    "средний тейпер": {
        "en": "mid taper (gradual blend at temple level)",
        "negative": "NOT low taper, NOT high fade"
    },
    
    # Fringe variants
    "с чёлкой": {
        "en": "WITH fringe/bangs (visible forehead fringe, textured)",
        "negative": "NOT without bangs, NOT swept back, fringe MUST be visible"
    },
    "без чёлки": {
        "en": "WITHOUT fringe/bangs (forehead exposed, hair swept back or short)",
        "negative": "NOT with bangs, NO fringe covering forehead"
    },
    
    # Crop fringe variants
    "прямая чёлка": {
        "en": "straight fringe (blunt cut, horizontal line)",
        "negative": "NOT textured fringe, NOT choppy, clean straight line"
    },
    "рваная чёлка": {
        "en": "textured/choppy fringe (irregular, piece-y ends)",
        "negative": "NOT blunt cut, NOT straight line, must be textured"
    },
    
    # Mullet variants
    "классический": {
        "en": "classic style (traditional, clean, timeless look)",
        "negative": "NOT modern edgy, NOT experimental"
    },
    "современный": {
        "en": "modern style (contemporary, edgy, trendy look)",
        "negative": "NOT old-fashioned, NOT traditional"
    },
}


def normalize_variant_ru(variant: str | None) -> str:
    """
    Приводит вариант к нормализованному виду (lower, strip, aliases).
    Пример: "Короткая" -> "короткие", "с челкой" -> "с чёлкой".
    """
    if not variant:
        return ""
    
    v = variant.strip().lower()
    # Сначала пробуем найти в алиасах (полное совпадение)
    if v in VARIANT_ALIASES:
        return VARIANT_ALIASES[v]
    
    return v


def translate_variant(variant: Optional[str]) -> dict:
    """
    Translate Russian variant to English with hard constraints.
    Returns dict with 'en' (English description) and 'negative' (what to avoid).
    """
    if not variant:
        return {"en": None, "negative": None}
    
    variant_lower = variant.lower().strip()
    
    # Direct match
    if variant_lower in VARIANT_MAPPING:
        return VARIANT_MAPPING[variant_lower]
    
    # Partial match
    for ru_key, translation in VARIANT_MAPPING.items():
        if ru_key in variant_lower or variant_lower in ru_key:
            return translation
    
    # Fallback: return original with generic constraint
    logger.warning(f"Unknown variant '{variant}', using as-is")
    return {"en": variant, "negative": None}


def get_style_template(style_id: Optional[str]) -> Optional[str]:
    if not style_id:
        return None
    if style_id in STYLE_TEMPLATES:
        return STYLE_TEMPLATES[style_id]["en"]
    # Partial match
    for k, v in STYLE_TEMPLATES.items():
        if k in style_id or style_id in k:
            return v["en"]
    return None


def get_style_prompt_hint(style_id: Optional[str]) -> Optional[str]:
    if not style_id:
        return None
    style_id = style_id.lower()
    return STYLE_PROMPT_HINTS.get(style_id)


def get_barber_snippet(style_id: Optional[str]) -> Optional[str]:
    if not style_id:
        return None
    style_id = style_id.lower()
    return BARBER_STYLE_SNIPPETS.get(style_id)

def build_single_photo_prompt(
    style_description: Optional[str] = None,
    custom_description: Optional[str] = None,
    style_id: Optional[str] = None,
    length_trend: str = "auto",
    hair_type: Optional[str] = None,
    face_shape: Optional[str] = None,
    variant: Optional[str] = None,
    wish: Optional[str] = None,
) -> str:
    prompt = BASE_HAIRSTYLE_RULES.strip() + "\n\n" + BASE_SINGLE_PHOTO_PROMPT
    
    parts = []
    template = get_style_template(style_id)
    if template:
        parts.append(f"Requested style template: {template}")
    elif style_description:
        parts.append(f"Base style: {style_description}")

    style_hint = get_style_prompt_hint(style_id)
    if style_hint:
        parts.append(f"Catalog prompt hint: {style_hint}")

    barber_snippet = get_barber_snippet(style_id)
    if barber_snippet:
        parts.append(f"Barber spec: {barber_snippet}")

    if custom_description:
        translated_description = translate_russian_barber_terms(custom_description)
        parts.append(f"User description: {translated_description}")
        parts.append("(Russian barber terms have been translated to precise English measurements)")

    if hair_type:
        parts.append(f"Client hair type: {hair_type}")
    
    # Добавляем вариант стрижки с переводом RU->EN и жёсткими ограничениями
    if variant:
        variant_translation = translate_variant(variant)
        variant_en = variant_translation.get("en") or variant
        variant_negative = variant_translation.get("negative")
        
        parts.append(f"🚨 CRITICAL VARIANT REQUIREMENT: {variant_en}")
        parts.append(f"This variant is MANDATORY and must be clearly visible in the result.")
        if variant_negative:
            parts.append(f"❌ FORBIDDEN: {variant_negative}")
        
        # Log for debugging (truncated, no secrets)
        logger.info(f"Variant applied: style_id={style_id}, variant='{variant}' -> '{variant_en[:50]}...'")
    
    # Добавляем пожелания пользователя
    if wish:
        parts.append(f"User wishes: {wish}")
        if variant:
            parts.append("(Note: if user wishes conflict with the required variant, the variant takes priority)")
    
    # Явное требование менять геометрию причёски
    parts.append("NO minimal changes: change haircut geometry (length/shape/volume/direction/fade/fringe). Do NOT keep original hairstyle shape.")

    style_text = "\n".join(parts) if parts else "Modern stylish haircut suitable for this face."
    prompt = prompt.replace("[STYLE_DESCRIPTION]", style_text)
    
    if length_trend == "shorter":
        prompt += "\n\nCRITICAL: Make hair SHORTER than original."
    elif length_trend == "longer":
        prompt += "\n\nCRITICAL: Make hair LONGER/MORE VOLUMINOUS than original."
        
    return prompt

BASE_DUAL_VIEW_PROMPT = f"""Professional barber editor: apply the SAME hairstyle to BOTH photos (front + profile).
Preserve face/skin/body/background on both photos; no beautification.
Hairstyle must be identical across angles (length, texture, fade, styling).

{IDENTITY_PRESERVATION_RULES}

Requested style:
[STYLE_DESCRIPTION]

Output: two realistic photos with the same haircut in both views."""

def build_dual_view_prompt(
    style_description: Optional[str] = None,
    custom_description: Optional[str] = None,
    style_id: Optional[str] = None,
    length_trend: str = "auto",
    hair_type: Optional[str] = None,
    face_shape: Optional[str] = None,
    variant: Optional[str] = None,
    wish: Optional[str] = None,
) -> str:
    """
    Строит промпт для dual-режима (анфас + профиль).
    Указывает модели, что нужно применить ОДНУ И ТУ ЖЕ причёску к обоим ракурсам.
    """
    prompt = BASE_HAIRSTYLE_RULES.strip() + "\n\n" + BASE_DUAL_VIEW_PROMPT
    
    parts = []
    template = get_style_template(style_id)
    if template:
        parts.append(f"Requested style template: {template}")
    elif style_description:
        parts.append(f"Base style: {style_description}")
        
    if custom_description:
        translated_description = translate_russian_barber_terms(custom_description)
        parts.append(f"User description: {translated_description}")
        parts.append("(Russian barber terms have been translated to precise English measurements)")

    if hair_type:
        parts.append(f"Client hair type: {hair_type}")
    
    # Добавляем вариант стрижки с переводом RU->EN и жёсткими ограничениями
    if variant:
        variant_translation = translate_variant(variant)
        variant_en = variant_translation.get("en") or variant
        variant_negative = variant_translation.get("negative")
        
        parts.append(f"🚨 CRITICAL VARIANT REQUIREMENT: {variant_en}")
        parts.append(f"This variant is MANDATORY and must be clearly visible in BOTH views.")
        if variant_negative:
            parts.append(f"❌ FORBIDDEN: {variant_negative}")
        
        # Log for debugging (truncated, no secrets)
        logger.info(f"Dual-view variant applied: style_id={style_id}, variant='{variant}' -> '{variant_en[:50]}...'")
    
    # Добавляем пожелания пользователя
    if wish:
        parts.append(f"User wishes: {wish}")
        if variant:
            parts.append("(Note: if user wishes conflict with the required variant, the variant takes priority)")
    
    style_text = "\n".join(parts) if parts else "Modern stylish haircut suitable for this face."
    prompt = prompt.replace("[STYLE_DESCRIPTION]", style_text)
    
    if length_trend == "shorter":
        prompt += "\n\nCRITICAL: Make hair SHORTER than original in BOTH views."
    elif length_trend == "longer":
        prompt += "\n\nCRITICAL: Make hair LONGER/MORE VOLUMINOUS than original in BOTH views."
    
    # Добавляем явное указание на согласованность
    prompt += "\n\nREMEMBER: The hairstyle must be IDENTICAL in both front and profile views - same length, same fade, same texture, same styling. The result should look natural and consistent."
        
    return prompt

def build_reference_prompt(
    extra_description: Optional[str] = None,
    length_trend: str = "auto",
) -> str:
    prompt = BASE_HAIRSTYLE_RULES.strip() + "\n\n" + BASE_REFERENCE_PROMPT
    if extra_description:
        translated_description = translate_russian_barber_terms(extra_description)
        prompt += f"\n\nUSER DESCRIPTION: {translated_description}"
        prompt += "\n(Russian barber terms have been translated to precise English measurements)"
    
    if length_trend == "shorter":
        prompt += "\n\nCRITICAL: Make hair SHORTER."
    elif length_trend == "longer":
        prompt += "\n\nCRITICAL: Make hair LONGER."
        
    return prompt


# ============== SERVICE CLASS ==============

class AIImagesService:
    def __init__(self) -> None:
        self._client: Optional[genai.Client] = None
        if config.GOOGLE_API_KEY:
            try:
                # Клиент создаём с дефолтными http_options — smoke-тесты с таким конфигом успешно работают с Gemini,
                # а кастомные таймауты приводили к ошибкам 'Manually set deadline 1s is too short' и нестабильным ReadTimeout.
                self._client = genai.Client(
                    api_key=config.GOOGLE_API_KEY
                )
                logger.info("AIImagesService: Gemini client initialized with default http_options")
            except Exception as e:
                logger.error(f"AIImagesService: client initialization error: {e}")
        else:
            logger.warning("AIImagesService: GOOGLE_API_KEY not set")
            
        # Используем модель из конфига, по умолчанию более быструю
        self._model = config.IMAGES_MODEL or "gemini-2.0-flash-preview-image-generation"
        logger.info(f"AIImagesService: using model {self._model}")

    def _log_timed(self, label: str, extra: dict | None, func: Callable, *args, **kwargs):
        """
        Вспомогательный метод: измеряет время работы func и пишет лог.
        label — короткое имя режима (HAIR_SINGLE, HAIR_DUAL_FRONT, HAIR_DUAL_PROFILE, HAIR_REFERENCE).
        extra — доп. инфа для лога (style_id, hair_type, face_shape и т.д.).
        """
        start = time.perf_counter()
        try:
            result = func(*args, **kwargs)
            elapsed = time.perf_counter() - start
            logger.info(
                "[%s] Gemini generation OK in %.1fs | extra=%s",
                label,
                elapsed,
                extra,
            )
            return result
        except Exception:
            elapsed = time.perf_counter() - start
            logger.warning(
                "[%s] Gemini generation FAILED after %.1fs | extra=%s",
                label,
                elapsed,
                extra,
                exc_info=True,
            )
            raise

    async def generate_hairstyle_single(
        self,
        image_bytes: bytes,
        style_description: Optional[str] = None,
        custom_description: Optional[str] = None,
        style_id: Optional[str] = None,
        hair_type: Optional[str] = None,
        face_shape: Optional[str] = None,
        variant: Optional[str] = None,
        wish: Optional[str] = None,
    ) -> tuple[bytes, str]:
        if not self._client:
            raise AIImagesError("Google API key not configured", error_code="internal_error")
            
        loop = asyncio.get_running_loop()
        try:
            return await asyncio.wait_for(
                loop.run_in_executor(
                    None,
                    self._generate_hairstyle_single_sync,
                    image_bytes,
                    style_description,
                    custom_description,
                    style_id,
                    hair_type,
                    face_shape,
                    variant,
                    wish
                ),
                timeout=SINGLE_TIMEOUT_SECONDS
            )
        except asyncio.TimeoutError:
            extra = {
                "mode": "single",
                "style_id": style_id,
                "hair_type": hair_type,
                "face_shape": face_shape,
            }
            logger.warning(
                "[HAIR_TIMEOUT] single timed out after %ss | extra=%s",
                SINGLE_TIMEOUT_SECONDS,
                extra
            )
            raise AIImagesError(
                "Gemini timeout - сервер не ответил вовремя",
                error_code="timeout",
                user_message="Сервер генерации не успел ответить. Попробуйте ещё раз."
            )

    async def generate_hairstyle_dual_view(
        self,
        front_bytes: bytes,
        profile_bytes: bytes,
        style_description: Optional[str] = None,
        custom_description: Optional[str] = None,
        style_id: Optional[str] = None,
        hair_type: Optional[str] = None,
        face_shape: Optional[str] = None,
        variant: Optional[str] = None,
        wish: Optional[str] = None,
    ) -> tuple[bytes, bytes]:
        """
        Генерация двух ракурсов (анфас + профиль) с согласованной причёской.
        Использует специальный промпт для dual-режима, который обеспечивает согласованность.
        """
        if not self._client:
            raise AIImagesError("Google API key not configured", error_code="internal_error")

        logger.info(f"AIImagesService: dual view generation started (style_id={style_id})")
        
        loop = asyncio.get_running_loop()
        try:
            return await asyncio.wait_for(
                loop.run_in_executor(
                    None,
                    self._generate_hairstyle_dual_view_sync,
                    front_bytes,
                    profile_bytes,
                    style_description,
                    custom_description,
                    style_id,
                    hair_type,
                    face_shape,
                    variant,
                    wish
                ),
                timeout=DUAL_TIMEOUT_SECONDS
            )
        except asyncio.TimeoutError:
            extra = {
                "mode": "dual_view",
                "style_id": style_id,
                "hair_type": hair_type,
                "face_shape": face_shape,
            }
            logger.warning(
                "[HAIR_TIMEOUT] dual_view timed out after %ss | extra=%s",
                DUAL_TIMEOUT_SECONDS,
                extra
            )
            raise AIImagesError(
                "Gemini timeout - сервер не ответил вовремя",
                error_code="timeout",
                user_message="Сервер генерации не успел ответить. Попробуйте ещё раз."
            )

    async def generate_hairstyle_dual_view_from_reference(
        self,
        front_bytes: bytes,
        profile_bytes: bytes,
        reference_bytes: bytes,
        extra_description: Optional[str] = None,
    ) -> tuple[bytes, bytes]:
        """Генерация двух ракурсов по референс-фото."""
        if not self._client:
            raise AIImagesError("Google API key not configured", error_code="internal_error")
        
        logger.info("[HAIR_TRYON_START] mode=dual_reference, has_description=%s", bool(extra_description))
        
        loop = asyncio.get_running_loop()
        try:
            return await asyncio.wait_for(
                loop.run_in_executor(
                    None,
                    self._generate_hairstyle_dual_view_from_reference_sync,
                    front_bytes, profile_bytes, reference_bytes, extra_description
                ),
                timeout=DUAL_TIMEOUT_SECONDS + 60
            )
        except asyncio.TimeoutError:
            logger.warning("[HAIR_TIMEOUT] dual_reference timed out after %ss", DUAL_TIMEOUT_SECONDS + 60)
            raise AIImagesError("Gemini timeout", error_code="timeout", 
                user_message="Сервер не успел ответить. Попробуйте ещё раз.")

    async def generate_hairstyle_from_reference(
        self,
        client_image_bytes: bytes,
        reference_image_bytes: bytes,
        extra_description: Optional[str] = None,
    ) -> bytes:
        if not self._client:
            raise AIImagesError("Google API key not configured", error_code="internal_error")
            
        loop = asyncio.get_running_loop()
        try:
            return await asyncio.wait_for(
                loop.run_in_executor(
                    None,
                    self._generate_hairstyle_from_reference_sync,
                    client_image_bytes,
                    reference_image_bytes,
                    extra_description
                ),
                timeout=REFERENCE_TIMEOUT_SECONDS
            )
        except asyncio.TimeoutError:
            extra = {
                "mode": "reference",
            }
            logger.warning(
                "[HAIR_TIMEOUT] reference timed out after %ss | extra=%s",
                REFERENCE_TIMEOUT_SECONDS,
                extra
            )
            raise AIImagesError(
                "Gemini timeout - сервер не ответил вовремя",
                error_code="timeout",
                user_message="Сервер генерации не успел ответить. Попробуйте ещё раз."
            )
        
    # Backward compatibility
    async def edit_hair_style(self, image_bytes: bytes, style_prompt: str, style_title: str) -> bytes:
        result, _ = await self.generate_hairstyle_single(image_bytes, style_description=style_prompt)
        return result

    async def generate_haircut_from_reference(
        self,
        selfie_bytes: bytes,
        reference_bytes: Optional[bytes],
        custom_description: Optional[str] = None,
        master_style: Optional[str] = None,
    ) -> bytes:
        if not reference_bytes:
            result, _ = await self.generate_hairstyle_single(
                selfie_bytes, 
                style_description=master_style, 
                custom_description=custom_description
            )
            return result
        
        desc = custom_description or ""
        if master_style:
            desc += f"\nMaster style: {master_style}"
            
        return await self.generate_hairstyle_from_reference(
            selfie_bytes,
            reference_bytes,
            extra_description=desc
        )

    def _generate_hairstyle_single_sync(
        self,
        image_bytes: bytes,
        style_description: Optional[str],
        custom_description: Optional[str],
        style_id: Optional[str],
        hair_type: Optional[str],
        face_shape: Optional[str],
        variant: Optional[str] = None,
        wish: Optional[str] = None,
    ) -> tuple[bytes, str]:
        """
        Генерация причёски — production-grade пайплайн.
        Использует улучшенные промпты и детальное логирование.
        """
        start_time = time.time()
        
        # Определяем режим и строим промпт
        tryon_mode = determine_tryon_mode(
            style_id=style_id,
            reference_photo=False,
            custom_description=custom_description,
        )
        
        length_trend = detect_length_trend(custom_description or style_description)
        translated_custom = translate_russian_barber_terms(custom_description) if custom_description else None
        
        # Получаем описание из каталога если есть style_id
        catalog_desc = None
        style_name = custom_description or style_description
        if style_id:
            template = get_style_template(style_id)
            if template:
                catalog_desc = template
                style_name = style_id
        
        # Строим промпт с системными инструкциями
        prompt = build_single_photo_prompt(
            style_description, custom_description, style_id, length_trend, hair_type, face_shape, variant, wish
        )
        
        # Вычисляем хеш промпта для отладки
        prompt_hash = compute_prompt_hash(prompt)
        
        prepared_image = prepare_face_image_for_gemini(
            image_bytes,
            mode="reference" if tryon_mode == TryOnMode.REFERENCE else "text",
        )
        input_hash = _compute_md5_hash(prepared_image)
        
        # Детальное логирование начала генерации
        logger.info(
            "[HAIR_TRYON_START] mode=%s, style_id=%s, style_name=%s, "
            "has_custom_desc=%s, hair_type=%s, face_shape=%s, input_hash=%s, model=%s",
            tryon_mode.value,
            style_id,
            style_name[:50] if style_name else None,
            bool(custom_description),
            hair_type,
            face_shape,
            input_hash[:8],
            self._model,
        )
        
        try:
            contents = [
                types.Content(
                    role="user",
                    parts=[
                        types.Part.from_text(text=prompt),
                        types.Part.from_bytes(data=prepared_image, mime_type="image/jpeg"),
                    ]
                )
            ]
            
            extra = {
                "mode": tryon_mode.value,
                "style_id": style_id,
                "hair_type": hair_type,
                "face_shape": face_shape,
                "length_trend": length_trend,
            }
            
            resp = self._log_timed(
                "HAIR_SINGLE",
                extra,
                self._client.models.generate_content,
                model=self._model,
                contents=contents,
                config=types.GenerateContentConfig(
                    response_modalities=["IMAGE"],
                    temperature=0.28,
                    top_p=0.8,
                    top_k=40,
                    candidate_count=1,
                )
            )
            
            img_bytes = self._extract_image_from_response(resp)
            if not img_bytes:
                logger.warning("[HAIR_TRYON_FAIL] No image in Gemini response, mode=%s", tryon_mode.value)
                raise AIImagesError("Gemini не вернул изображение", error_code="bad_photo")
            
            elapsed = time.time() - start_time
            
            # Логируем similarity (без ретраев)
            similarity_value = None
            if SIMILARITY_THRESHOLD is not None and np is not None:
                try:
                    img1 = Image.open(io.BytesIO(prepared_image)).convert('RGB')
                    img2 = Image.open(io.BytesIO(img_bytes)).convert('RGB')
                    target_size = (64, 64)
                    img1_small = img1.resize(target_size, Image.Resampling.LANCZOS)
                    img2_small = img2.resize(target_size, Image.Resampling.LANCZOS)
                    arr1 = np.array(img1_small, dtype=np.float32)
                    arr2 = np.array(img2_small, dtype=np.float32)
                    mse = np.mean((arr1 - arr2) ** 2)
                    max_mse = 255.0 ** 2
                    similarity_value = 1.0 - (mse / max_mse)
                except Exception as e:
                    logger.debug(f"Similarity check failed: {e}")
                    
            # Детальное логирование успешного завершения
                    logger.info(
                "[HAIR_TRYON_SUCCESS] mode=%s, style_id=%s, elapsed=%.1fs, "
                "similarity=%.4f, result_size=%d bytes",
                tryon_mode.value,
                style_id,
                elapsed,
                similarity_value or 0.0,
                len(img_bytes),
            )
            
            # Конвертируем в вертикальный портретный формат 9:16
            portrait_bytes = convert_to_portrait(img_bytes)
            logger.info(f"[PORTRAIT] Converted to portrait: {len(img_bytes)} -> {len(portrait_bytes)} bytes")
            
            return portrait_bytes, prompt_hash
            
        except AIImagesError:
            raise
        except Exception as e:
            elapsed = time.time() - start_time
            logger.error(
                "[HAIR_TRYON_ERROR] mode=%s, style_id=%s, elapsed=%.1fs, error=%s",
                tryon_mode.value,
                style_id,
                elapsed,
                str(e),
                exc_info=True,
            )
            self._handle_gemini_error(e)

    def _generate_hairstyle_dual_view_sync(
        self,
        front_bytes: bytes,
        profile_bytes: bytes,
        style_description: Optional[str],
        custom_description: Optional[str],
        style_id: Optional[str],
        hair_type: Optional[str],
        face_shape: Optional[str],
        variant: Optional[str] = None,
        wish: Optional[str] = None,
    ) -> tuple[bytes, bytes]:
        """
        Генерация двух ракурсов (анфас + профиль) с согласованной причёской.
        Production-grade пайплайн с детальным логированием.
        Делает два последовательных запроса: сначала анфас, затем профиль с референсом на анфас для согласованности.
        """
        start_time = time.time()
        
        # Определяем режим
        tryon_mode = determine_tryon_mode(
            style_id=style_id,
            reference_photo=False,
            custom_description=custom_description,
        )
        
        length_trend = detect_length_trend(custom_description or style_description)
        translated_custom = translate_russian_barber_terms(custom_description) if custom_description else None
        
        # Шаг 1: Генерируем анфас с улучшенным промптом
        front_prompt = build_single_photo_prompt(
            style_description, custom_description, style_id, length_trend, hair_type, face_shape, variant, wish
        )
        front_prompt += "\n\nThis is the FRONT view. Apply the requested hairstyle to this front-facing photo."
        
        prepared_front = prepare_face_image_for_gemini(front_bytes, mode="text")
        front_input_hash = _compute_md5_hash(prepared_front)
        
        # Детальное логирование начала dual view
        logger.info(
            "[HAIR_TRYON_START] mode=dual_view, tryon_mode=%s, style_id=%s, "
            "has_custom_desc=%s, length_trend=%s, front_hash=%s, model=%s",
            tryon_mode.value,
            style_id,
            bool(custom_description),
            length_trend,
            front_input_hash[:8],
            self._model,
        )
        
        try:
            # Генерируем анфас
            front_contents = [
                types.Content(
                    role="user",
                    parts=[
                        types.Part.from_text(text=front_prompt),
                        types.Part.from_bytes(data=prepared_front, mime_type="image/jpeg"),
                    ]
                )
            ]
            
            front_extra = {
                "mode": "dual_front",
                "style_id": style_id,
                "hair_type": hair_type,
                "face_shape": face_shape,
            }
            
            front_resp = self._log_timed(
                "HAIR_DUAL_FRONT",
                front_extra,
                self._client.models.generate_content,
                model=self._model,
                contents=front_contents,
                config=types.GenerateContentConfig(
                    response_modalities=["IMAGE"],
                    temperature=0.28,
                    top_p=0.8,
                    top_k=40,
                    candidate_count=1,
                )
            )
            
            front_result_bytes = self._extract_image_from_response(front_resp)
            if not front_result_bytes:
                logger.warning("No image in Gemini response (front view)")
                raise AIImagesError("Gemini не вернул изображение для анфаса", error_code="bad_photo")
            
            front_elapsed = time.time() - start_time
            logger.info(f"Front view generated: time={front_elapsed:.1f}s")
            
            # Шаг 2: Генерируем профиль, используя результат анфаса как референс для согласованности
            # Используем специальный промпт для профиля, который явно указывает на согласованность
            profile_prompt = BASE_HAIRSTYLE_RULES.strip() + "\n\n"
            profile_prompt += "Professional barber photo editor: Apply the SAME hairstyle from the FRONT VIEW to this PROFILE VIEW.\n\n"
            profile_prompt += "CRITICAL: FIRST preserve from PROFILE PHOTO (IMAGE_A):\n"
            profile_prompt += "1. **HAIR COLOR** - Keep the EXACT same color as client's original\n"
            profile_prompt += "2. **HAIR STRUCTURE** - Keep the EXACT same structure (straight/wavy/curly)\n"
            profile_prompt += "3. **FACE** - Keep EXACTLY the same (shape, features, skin tone, age, ethnicity)\n\n"
            profile_prompt += "TWO IMAGES PROVIDED:\n"
            profile_prompt += "1. PROFILE PHOTO (IMAGE_A): Person from the side (this is the photo to edit)\n"
            profile_prompt += "2. FRONT RESULT (IMAGE_B): The SAME person with the requested hairstyle applied (front view - use as reference for consistency)\n\n"
            profile_prompt += "CRITICAL REQUIREMENTS:\n"
            profile_prompt += "- Apply the EXACT SAME hairstyle SHAPE to the profile view as shown in the front result\n"
            profile_prompt += "- The hairstyle must be IDENTICAL: same length, same fade, same styling, same volume\n"
            profile_prompt += "- PRESERVE: Hair COLOR (keep client's original), Hair STRUCTURE (keep client's natural texture), Face (shape, features, expression, skin tone, age, ethnicity), body, clothes, background\n"
            profile_prompt += "- CHANGE: Only hairstyle SHAPE and LENGTH, matching the front result exactly\n\n"
            
            # Добавляем описание стиля
            parts = []
            template = get_style_template(style_id)
            if template:
                parts.append(f"Requested style template: {template}")
            elif style_description:
                parts.append(f"Base style: {style_description}")
                
            style_hint = get_style_prompt_hint(style_id)
            if style_hint:
                parts.append(f"Catalog prompt hint: {style_hint}")

            barber_snippet = get_barber_snippet(style_id)
            if barber_snippet:
                parts.append(f"Barber spec: {barber_snippet}")

            if translated_custom:
                parts.append(f"User description: {translated_custom}")
                parts.append("(Russian barber terms have been translated to precise English measurements)")

            if hair_type:
                parts.append(f"Client hair type: {hair_type}")
            
            parts.append("NO minimal changes: change haircut geometry (length/shape/volume/direction/fade/fringe). Do NOT keep original hairstyle shape.")

            style_text = "\n".join(parts) if parts else "Modern stylish haircut suitable for this face."
            profile_prompt += f"REQUESTED STYLE:\n{style_text}\n\n"
            
            if length_trend == "shorter":
                profile_prompt += "CRITICAL: Make hair SHORTER than original, matching the front result.\n"
            elif length_trend == "longer":
                profile_prompt += "CRITICAL: Make hair LONGER/MORE VOLUMINOUS than original, matching the front result.\n"
            
            profile_prompt += "\nOUTPUT: Profile view photo with the EXACT SAME hairstyle as the front result."
            
            prepared_profile = prepare_face_image_for_gemini(profile_bytes, mode="text")
            profile_input_hash = _compute_md5_hash(prepared_profile)
            
            logger.info(f"Gemini dual view: generating PROFILE (input_hash={profile_input_hash[:8]})")
            
            # Отправляем профиль + результат анфаса как референс
            profile_contents = [
                types.Content(
                    role="user",
                    parts=[
                        types.Part.from_text(text=profile_prompt),
                        types.Part.from_bytes(data=prepared_profile, mime_type="image/jpeg"),
                        types.Part.from_bytes(data=front_result_bytes, mime_type="image/jpeg"),
                    ]
                )
            ]
            
            profile_extra = {
                "mode": "dual_profile",
                "style_id": style_id,
                "hair_type": hair_type,
                "face_shape": face_shape,
            }
            
            profile_resp = self._log_timed(
                "HAIR_DUAL_PROFILE",
                profile_extra,
                self._client.models.generate_content,
                model=self._model,
                contents=profile_contents,
                config=types.GenerateContentConfig(
                    response_modalities=["IMAGE"],
                    temperature=0.28,
                    top_p=0.8,
                    top_k=40,
                    candidate_count=1,
                )
            )
            
            profile_result_bytes = self._extract_image_from_response(profile_resp)
            if not profile_result_bytes:
                logger.warning("[HAIR_TRYON_FAIL] No image in Gemini response (profile view), mode=dual_view")
                raise AIImagesError("Gemini не вернул изображение для профиля", error_code="bad_photo")
            
            total_elapsed = time.time() - start_time
            profile_elapsed = total_elapsed - front_elapsed
            
            # Детальное логирование успешного завершения dual view
            logger.info(
                "[HAIR_TRYON_SUCCESS] mode=dual_view, style_id=%s, total_elapsed=%.1fs, "
                "front_elapsed=%.1fs, profile_elapsed=%.1fs, "
                "front_size=%d bytes, profile_size=%d bytes",
                style_id,
                total_elapsed,
                front_elapsed,
                profile_elapsed,
                len(front_result_bytes),
                len(profile_result_bytes),
            )
            
            # Конвертируем оба результата в вертикальный портретный формат 9:16
            front_portrait = convert_to_portrait(front_result_bytes)
            profile_portrait = convert_to_portrait(profile_result_bytes)
            logger.info(f"[PORTRAIT] Dual view converted to portrait format")
            
            return front_portrait, profile_portrait
            
        except AIImagesError:
            raise
        except Exception as e:
            elapsed = time.time() - start_time
            logger.error(
                "[HAIR_TRYON_ERROR] mode=dual_view, style_id=%s, elapsed=%.1fs, error=%s",
                style_id,
                elapsed,
                str(e),
                exc_info=True,
            )
            self._handle_gemini_error(e)

    def _generate_hairstyle_dual_view_from_reference_sync(
        self,
        front_bytes: bytes,
        profile_bytes: bytes,
        reference_bytes: bytes,
        extra_description: Optional[str],
    ) -> tuple[bytes, bytes]:
        """
        Dual view + Reference - PRODUCTION GRADE.
        Ключевые принципы:
        1. Все изображения в ОДНОМ Content блоке с чёткими метками
        2. Temperature = 0.05 для точного копирования
        3. Агрессивный промпт с явными указаниями
        """
        start_time = time.time()
        
        prep_front = prepare_face_image_for_gemini(front_bytes, mode="reference")
        prep_profile = prepare_face_image_for_gemini(profile_bytes, mode="reference")
        prep_ref = prepare_face_image_for_gemini(reference_bytes, mode="reference")
        translated_extra = translate_russian_barber_terms(extra_description) if extra_description else None
        
        logger.info("[HAIR_DUAL_REF] Starting dual view from reference generation...")
        
        # ================== ШАГ 1: АНФАС ==================
        front_prompt = f"""TASK: Copy the EXACT hairstyle SHAPE from IMAGE_B onto the person in IMAGE_A, while PRESERVING the client's natural hair color and structure.

CRITICAL: FIRST analyze IMAGE_A (CLIENT) and PRESERVE:
1. **CLIENT'S HAIR COLOR** - Identify and KEEP the exact color (black/brown/blonde/etc.) - DO NOT copy color from reference
2. **CLIENT'S HAIR STRUCTURE** - Identify if hair is straight/wavy/curly - KEEP this structure, apply cut to it
3. **CLIENT'S FACE** - Keep EXACTLY the same (shape, features, expression, skin tone, age, ethnicity) - NEVER change

THEN copy from IMAGE_B (REFERENCE):
1. Hair LENGTH - exactly the same (short/medium/long)
2. FADE/SIDES - exactly the same type (skin fade/low/mid/high/none)
3. STYLING DIRECTION - exactly the same (forward/back/side)
4. Hair VOLUME - exactly the same (flat/voluminous)
5. FRINGE/BANGS - exactly the same style
6. Overall SHAPE and CUT - exactly the same

ABSOLUTE RULES:
✅ DO:
- Copy the haircut SHAPE, LENGTH, FADE, and STYLING from reference
- Keep the client's EXACT hair COLOR (do not copy color from reference)
- Keep the client's EXACT hair STRUCTURE (if client has straight hair, keep it straight)
- Keep the client's EXACT face (never change face)

❌ DO NOT:
- Change hair COLOR - keep client's original color ALWAYS
- Change hair STRUCTURE - apply cut to client's natural texture
- Change FACE - keep exactly the same (shape, features, skin tone, age, ethnicity)
- Change background, clothes, lighting

{"ADDITIONAL REQUEST: " + translated_extra if translated_extra else ""}

OUTPUT: Generate ONE photo showing the person from IMAGE_A with the EXACT hairstyle SHAPE from IMAGE_B, but with original hair COLOR and STRUCTURE preserved.
The result must look like the client just got this EXACT haircut at a barbershop.

IMAGE_A (CLIENT - analyze and preserve color/structure/face):"""

        try:
            # Все изображения в ОДНОМ Content с чёткими метками
            front_contents = [
                types.Content(
                    role="user",
                    parts=[
                        types.Part.from_text(text=front_prompt),
                        types.Part.from_bytes(data=prep_front, mime_type="image/jpeg"),
                        types.Part.from_text(text="\n\nIMAGE_B (REFERENCE - copy this EXACT haircut):"),
                        types.Part.from_bytes(data=prep_ref, mime_type="image/jpeg"),
                        types.Part.from_text(text="\n\nNow generate the result: CLIENT with REFERENCE hairstyle."),
                    ]
                )
            ]
            
            front_resp = self._client.models.generate_content(
                model=self._model,
                contents=front_contents,
                config=types.GenerateContentConfig(
                    response_modalities=["IMAGE"],
                    temperature=0.22,
                    top_p=0.8,
                    top_k=40,
                    candidate_count=1,
                )
            )
            front_result = self._extract_image_from_response(front_resp)
            if not front_result:
                raise AIImagesError("Нет изображения для анфаса", error_code="bad_photo")
            
            front_elapsed = time.time() - start_time
            logger.info("[HAIR_DUAL_REF] Front done in %.1fs, size=%d bytes", front_elapsed, len(front_result))
            
            # ================== ШАГ 2: ПРОФИЛЬ ==================
            profile_prompt = f"""TASK: Apply the SAME hairstyle to the PROFILE view, preserving the client's natural hair color and structure.

You have THREE images:
- IMAGE_A = Client PROFILE photo (edit this)
- IMAGE_B = Reference hairstyle (the target style)
- IMAGE_C = FRONT result (same client with the new haircut already applied)

CRITICAL: FIRST preserve from IMAGE_A (CLIENT):
1. **HAIR COLOR** - Keep the EXACT same color as client's original
2. **HAIR STRUCTURE** - Keep the EXACT same structure (straight/wavy/curly)
3. **FACE** - Keep EXACTLY the same (shape, features, skin tone, age, ethnicity)

YOUR JOB: Make IMAGE_A have the IDENTICAL haircut SHAPE as IMAGE_C.

CRITICAL - The profile view MUST show:
1. The SAME fade level on the sides (copy from IMAGE_B and IMAGE_C)
2. The SAME length on top (visible from side angle)
3. The SAME back of head shape
4. The SAME overall silhouette

ABSOLUTE RULES:
✅ DO:
- Match the haircut SHAPE from IMAGE_C exactly
- Keep the client's EXACT hair COLOR
- Keep the client's EXACT hair STRUCTURE
- Keep the client's EXACT face

❌ DO NOT:
- Change hair COLOR - keep client's original color
- Change hair STRUCTURE - keep client's natural texture
- Change FACE - keep exactly the same
- Change background, clothes, lighting
- Create a different hairstyle
- Make it look different from the front result

{"ADDITIONAL REQUEST: " + translated_extra if translated_extra else ""}

IMAGE_A (CLIENT PROFILE - preserve color/structure/face, match haircut from IMAGE_C):"""

            profile_contents = [
                types.Content(
                    role="user",
                    parts=[
                        types.Part.from_text(text=profile_prompt),
                        types.Part.from_bytes(data=prep_profile, mime_type="image/jpeg"),
                        types.Part.from_text(text="\n\nIMAGE_B (REFERENCE hairstyle):"),
                        types.Part.from_bytes(data=prep_ref, mime_type="image/jpeg"),
                        types.Part.from_text(text="\n\nIMAGE_C (FRONT RESULT - match this haircut):"),
                        types.Part.from_bytes(data=front_result, mime_type="image/jpeg"),
                        types.Part.from_text(text="\n\nNow generate: PROFILE view with the SAME haircut as FRONT RESULT."),
                    ]
                )
            ]
            
            profile_resp = self._client.models.generate_content(
                model=self._model,
                contents=profile_contents,
                config=types.GenerateContentConfig(
                    response_modalities=["IMAGE"],
                    temperature=0.22,
                    top_p=0.8,
                    top_k=40,
                    candidate_count=1,
                )
            )
            profile_result = self._extract_image_from_response(profile_resp)
            if not profile_result:
                raise AIImagesError("Нет изображения для профиля", error_code="bad_photo")
            
            total_elapsed = time.time() - start_time
            logger.info(
                "[HAIR_TRYON_SUCCESS] dual_reference done in %.1fs (front=%.1fs, profile=%.1fs)",
                total_elapsed, front_elapsed, total_elapsed - front_elapsed
            )
            
            # Конвертируем оба результата в вертикальный портретный формат 9:16
            front_portrait = convert_to_portrait(front_result)
            profile_portrait = convert_to_portrait(profile_result)
            logger.info(f"[PORTRAIT] Dual reference converted to portrait format")
            
            return front_portrait, profile_portrait
            
        except AIImagesError:
            raise
        except Exception as e:
            logger.error("[HAIR_TRYON_ERROR] dual_reference: %s", e, exc_info=True)
            self._handle_gemini_error(e)

    def _generate_hairstyle_from_reference_sync(
        self,
        client_bytes: bytes,
        reference_bytes: bytes,
        extra_description: Optional[str],
    ) -> bytes:
        """
        Генерация по референсу — PRODUCTION GRADE.
        Принципы:
        1. Все изображения в ОДНОМ Content с чёткими метками
        2. Temperature = 0.05 для максимальной точности копирования
        3. Простой и агрессивный промпт
        """
        start_time = time.time()
        
        prep_client = prepare_face_image_for_gemini(client_bytes, mode="reference")
        prep_ref = prepare_face_image_for_gemini(reference_bytes, mode="reference")
        translated_extra = translate_russian_barber_terms(extra_description) if extra_description else None
        
        client_hash = _compute_md5_hash(prep_client)[:8]
        ref_hash = _compute_md5_hash(prep_ref)[:8]
        
        logger.info(
            "[HAIR_TRYON_START] mode=reference, has_desc=%s, client_hash=%s, ref_hash=%s",
            bool(extra_description), client_hash, ref_hash
        )
        
        # Улучшенный промпт с сохранением цвета и структуры волос
        prompt = f"""TASK: Copy the EXACT hairstyle SHAPE from IMAGE_B onto the person in IMAGE_A, while PRESERVING the client's natural hair color and structure.

CRITICAL: FIRST analyze IMAGE_A (CLIENT) and PRESERVE:
1. **CLIENT'S HAIR COLOR** - Identify and KEEP the exact color (black/brown/blonde/etc.) - DO NOT copy color from reference
2. **CLIENT'S HAIR STRUCTURE** - Identify if hair is straight/wavy/curly - KEEP this structure, apply cut to it
3. **CLIENT'S FACE** - Keep EXACTLY the same (shape, features, expression, skin tone, age, ethnicity) - NEVER change

THEN copy from IMAGE_B (REFERENCE):
1. Hair LENGTH - exactly (short/medium/long)
2. FADE/SIDES - exactly (skin fade/low/mid/high/none)
3. STYLING DIRECTION - exactly (forward/back/side)
4. Hair VOLUME - exactly (flat/voluminous)
5. FRINGE/BANGS - exactly the same style
6. Overall SHAPE and CUT - exactly the same

ABSOLUTE RULES:
✅ DO:
- Copy the haircut SHAPE, LENGTH, FADE, and STYLING from reference
- Keep the client's EXACT hair COLOR (do not copy color from reference)
- Keep the client's EXACT hair STRUCTURE (if client has straight hair, keep it straight)
- Keep the client's EXACT face (never change face)

❌ DO NOT:
- Change hair COLOR - keep client's original color ALWAYS
- Change hair STRUCTURE - apply cut to client's natural texture
- Change FACE - keep exactly the same (shape, features, skin tone, age, ethnicity)
- Change background, clothes, lighting

{"ADDITIONAL: " + translated_extra if translated_extra else ""}

OUTPUT: ONE photo - person from IMAGE_A with EXACT haircut SHAPE from IMAGE_B, but with original hair COLOR and STRUCTURE preserved.

IMAGE_A (CLIENT - analyze and preserve color/structure/face):"""

        try:
            # Все в ОДНОМ Content блоке с чёткими метками
            contents = [
                types.Content(
                    role="user",
                    parts=[
                        types.Part.from_text(text=prompt),
                        types.Part.from_bytes(data=prep_client, mime_type="image/jpeg"),
                        types.Part.from_text(text="\n\nIMAGE_B (REFERENCE - copy this EXACT haircut):"),
                        types.Part.from_bytes(data=prep_ref, mime_type="image/jpeg"),
                        types.Part.from_text(text="\n\nGenerate result: CLIENT with REFERENCE hairstyle."),
                    ]
                )
            ]
            
            resp = self._client.models.generate_content(
                model=self._model,
                contents=contents,
                config=types.GenerateContentConfig(
                    response_modalities=["IMAGE"],
                    temperature=0.22,
                    top_p=0.8,
                    top_k=40,
                    candidate_count=1,
                )
            )
            
            img_bytes = self._extract_image_from_response(resp)
            if not img_bytes:
                logger.warning("[HAIR_TRYON_FAIL] No image in Gemini response, mode=reference")
                raise AIImagesError("Gemini не вернул изображение", error_code="bad_photo")
            
            elapsed = time.time() - start_time
            logger.info(
                "[HAIR_TRYON_SUCCESS] mode=reference, elapsed=%.1fs, size=%d bytes",
                elapsed, len(img_bytes)
            )
            
            # Конвертируем в вертикальный портретный формат 9:16
            portrait_bytes = convert_to_portrait(img_bytes)
            logger.info(f"[PORTRAIT] Converted to portrait: {len(img_bytes)} -> {len(portrait_bytes)} bytes")
            
            return portrait_bytes
                
        except AIImagesError:
            raise
        except Exception as e:
            elapsed = time.time() - start_time
            logger.error(
                "[HAIR_TRYON_ERROR] mode=reference, elapsed=%.1fs, error=%s",
                elapsed, str(e), exc_info=True
            )
            self._handle_gemini_error(e)

    def _extract_image_from_response(self, resp) -> Optional[bytes]:
        if not resp.candidates:
            return None
        
        for cand in resp.candidates:
            if cand.finish_reason not in ["STOP", None, 0]:
                logger.warning(f"Finish reason: {cand.finish_reason}")
                
            if cand.content and cand.content.parts:
                for part in cand.content.parts:
                    if part.inline_data and part.inline_data.data:
                        data = part.inline_data.data
                        if isinstance(data, str):
                            return base64.b64decode(data)
                        return data
        return None

    def _handle_gemini_error(self, e: Exception):
        """
        Обработка ошибок Gemini — без ретраев, сразу выбрасываем исключение.
        """
        err_msg = str(e).lower()
        err_type = type(e).__name__
        logger.error(f"Gemini error ({err_type}): {e}")
        
        # ConnectTimeout / сетевые проблемы (актуально для РФ без VPN/прокси)
        # Примечание: ConnectTimeout из России — это инфраструктурная/сетевая проблема
        # (VPN / прокси / сервер за пределами РФ), а не проблема логики ai_images.py
        if "connecttimeout" in err_msg or "connect timeout" in err_msg or "connection" in err_msg:
            raise AIImagesError(
                "Network connection error - cannot reach Gemini API",
                error_code="service_unavailable",
                user_message="Не удалось подключиться к серверу генерации. Проверьте интернет-соединение."
            )
        
        # Таймаут — специальный код для фронта
        if "timeout" in err_msg or "timed out" in err_msg or "deadline" in err_msg:
            raise AIImagesError(
                "Gemini timeout - сервер не ответил вовремя",
                error_code="timeout",
                user_message="Сервер генерации не успел ответить. Попробуйте ещё раз."
            )
        
        # Rate limit
        if "429" in err_msg or "quota" in err_msg or "rate" in err_msg:
            raise AIImagesError(
                "Rate limit exceeded",
                error_code="limit_exceeded",
                user_message="Слишком много запросов. Подождите немного."
            )
        
        # Сервис недоступен
        if any(x in err_msg for x in ["500", "503", "unavailable", "internal"]):
            raise AIImagesError(
                "Service unavailable",
                error_code="service_unavailable",
                user_message="Сервис временно недоступен. Попробуйте позже."
            )
        
        # Плохой запрос / невалидное фото
        if "400" in err_msg or "invalid" in err_msg or "argument" in err_msg:
            raise AIImagesError(
                "Bad request / Invalid image",
                error_code="bad_photo",
                user_message="Не удалось обработать фото. Попробуйте другое изображение."
            )
        
        # Общая ошибка
        raise AIImagesError(
            f"Gemini error: {e}",
            error_code="internal_error",
            user_message="Произошла ошибка при генерации. Попробуйте ещё раз."
        )


ai_images_service = AIImagesService()
