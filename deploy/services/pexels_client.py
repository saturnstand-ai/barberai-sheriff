"""
Клиент для поиска примерных фото стрижек через Pexels API
Используется для получения reference_image_url для карточек рекомендаций
"""

import logging
from typing import Optional
import httpx

from config import config

logger = logging.getLogger(__name__)


async def search_haircut_image(query: str) -> Optional[str]:
    """
    Ищет одно подходящее фото стрижки на Pexels и возвращает URL картинки.
    
    Args:
        query: Текстовый запрос для поиска на английском (например, "male side part haircut, front view, barbershop")
    
    Returns:
        URL изображения (large или medium размер) или None, если ничего не найдено или нет ключа
    """
    if not config.PEXELS_API_KEY:
        logger.debug("Pexels API key не настроен, пропускаем поиск изображения")
        return None

    # Логируем query для отладки (без API ключа)
    logger.info("Pexels search query: %s", query)

    headers = {
        "Authorization": config.PEXELS_API_KEY,
    }

    params = {
        "query": query,
        "per_page": 1,
        "orientation": "portrait",
    }

    try:
        async with httpx.AsyncClient(
            base_url=config.PEXELS_API_BASE_URL,
            timeout=10.0
        ) as client:
            resp = await client.get("/search", headers=headers, params=params)
            resp.raise_for_status()
    except httpx.HTTPStatusError as e:
        logger.warning(f"Pexels API error {e.response.status_code}: {e.response.text[:200]}")
        return None
    except httpx.TimeoutException:
        logger.warning("Pexels API timeout")
        return None
    except httpx.RequestError as e:
        logger.warning(f"Pexels API request error: {str(e)}")
        return None
    except Exception as e:
        logger.warning(f"Pexels API unexpected error: {str(e)}")
        return None

    try:
        data = resp.json()
        photos = data.get("photos") or []
        
        if not photos:
            logger.debug(f"Pexels: не найдено фото по запросу '{query[:50]}...'")
            return None

        photo = photos[0]
        src = photo.get("src") or {}
        
        # Предпочитаем large, если нет - medium
        image_url = src.get("large") or src.get("medium")
        
        if image_url:
            logger.debug(f"Pexels: найдено изображение для запроса '{query[:50]}...'")
            return image_url
        else:
            logger.warning("Pexels: фото найдено, но нет URL в src")
            return None
            
    except Exception as e:
        logger.warning(f"Pexels: ошибка парсинга ответа: {str(e)}")
        return None

