"""
Сервис AI-опроса для подбора стрижек через Gemini
Используется ТОЛЬКО для текстовых задач (опрос, подбор вариантов)
"""

import json
import logging
from typing import Dict, Any, Optional, List

from config import config
from services.pexels_client import search_haircut_image
from services.ai_gemini_text import gemini_text_service, GeminiTextError

logger = logging.getLogger(__name__)


class HairQuizAIError(Exception):
    """Ошибка при работе с AI-опросом"""
    pass


class HairQuizAIService:
    """
    Сервис для подбора стрижек через Gemini.
    Используется для текстового анализа ответов пользователя и генерации рекомендаций.
    """

    def __init__(self) -> None:
        logger.info("HairQuizAIService: инициализирован (использует Gemini)")

    async def suggest_haircuts(
        self,
        answers: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        Подбирает варианты стрижек на основе ответов пользователя.
        
        Args:
            answers: Словарь с ответами пользователя:
                - face_shape: str - форма головы/лица
                - hair_type: str - тип волос
                - density: str - густота/плотность
                - styling_time: str - сколько времени готов тратить на укладку
                - lifestyle: str - стиль жизни/дресс-код
                - boldness_level: str - готовность к смелым экспериментам (1-5)
        
        Returns:
            Dict с ключом "variants" - список вариантов стрижек:
            {
                "variants": [
                    {
                        "id": "string_slug",
                        "title": "название на русском",
                        "description": "описание на русском",
                        "image_prompt_en": "prompt для генерации на английском",
                        "short_tags": ["tag1", "tag2"]
                    }
                ]
            }
        
        Raises:
            HairQuizAIError: при ошибках API или парсинга
        """

        # Формируем system prompt с привязкой к реальным style_id из каталога
        system_prompt = """You are a professional male barber and hairstylist consultant.

Your task: Based on the client's answers to a questionnaire, suggest 2-3 haircut options from the available barbershop catalog.

AVAILABLE HAIRCUT STYLES (use EXACT style_id from this list):
- "fade" - Фейд (классическая стрижка с плавным переходом, бока короткие)
- "textured_crop" - Текстурный кропп (текстурный верх с рваной чёлкой, современный)
- "side_part" - Сайд парт (классическая стрижка с боковым пробором, элегантная)
- "slick_back" - Сликбэк (гладко зачёсанные назад волосы, требует укладки)
- "wolf_cut" - Wolf cut (многослойная стрижка с объёмом, модная)
- "taper_fade" - Тейпер фейд (плавный переход на висках, универсальная)
- "curtains" - Шторы (чёлка, разделённая на две стороны, закрывает лоб)
- "mullet" - Маллет (короткий верх, удлинённый затылок, смелый выбор)
- "pompadour" - Помпадур (объёмная укладка назад, требует времени)
- "caesar" - Цезарь (короткая стрижка с горизонтальной чёлкой)
- "quiff" - Квифф (объём вверх и вперёд, стильный)
- "flow_cut" - Стрижка flow (средняя длина с естественным потоком)
- "long_crop" - Удлинённый кропп (удлинённая версия кроппа с чёлкой)
- "classic_long" - Классическая удлинённая (средняя длина, естественно)
- "crop" - Кропп (текстурный верх с чёлкой, низкие требования к укладке)
- "undercut" - Андеркат (резкий контраст между боками и верхом)
- "curly_volume" - Кудри (объёмная стрижка для натуральных кудрей)
- "messy_style" - Небрежный стиль (намеренно небрежная укладка)
- "buzz" - Бокс (очень короткая стрижка машинкой, без укладки)
- "fringe" - С чёлкой (стрижка с выраженной чёлкой)

INPUT DATA STRUCTURE (new quiz format):
- styling_direction: how client usually styles hair {back, forward, side, none}
- fringe_preference: wants bangs/fringe? {yes, no, unsure}
- top_length: preferred top length {short (до 3см), medium (3-7см), long (7+см)}
- sides_style: sides/back style {skin (skin fade), short_fade (low/mid fade), taper (taper/scissors)}
- styling_time: time for styling {minimal (0-2 min), moderate (3-7 min), extended (10+ min)}
- hair_type: hair texture {straight, wavy, curly}
- face_shape: face shape {oval, round, square, rectangular, triangle, heart}
- beard: beard style {none, stubble, full}

MATCHING LOGIC:
1. styling_direction=back → suggest slick_back, pompadour, quiff
2. styling_direction=forward → suggest crop, textured_crop, caesar, fringe
3. styling_direction=side → suggest side_part, taper_fade
4. fringe_preference=yes → prioritize crop, textured_crop, curtains, fringe, caesar
5. fringe_preference=no → prioritize fade, slick_back, buzz, pompadour
6. top_length=short → buzz, fade, caesar, crop
7. top_length=medium → textured_crop, quiff, side_part, taper_fade
8. top_length=long → wolf_cut, flow_cut, curtains, pompadour, classic_long
9. sides_style=skin → fade, undercut, buzz
10. sides_style=short_fade → taper_fade, textured_crop, crop
11. sides_style=taper → side_part, classic_long, flow_cut
12. styling_time=minimal → buzz, fade, crop, caesar (low maintenance)
13. styling_time=extended → pompadour, slick_back, quiff (high maintenance)
14. hair_type=curly → curly_volume, messy_style, flow_cut
15. face_shape=round → add height (quiff, pompadour) to elongate
16. face_shape=rectangular → avoid too much height, suggest side_part, curtains
17. beard=full → complements fade, undercut, slick_back well

IMPORTANT RULES:
- Return STRICTLY JSON only, no markdown, no code blocks, no extra text.
- Use ONLY style_id from the list above - do NOT invent new IDs.
- Match recommendations primarily to styling preferences (direction, fringe, length, sides).
- Consider face shape and hair type as secondary factors.
- Provide clear reasoning in Russian explaining WHY this style fits the client's answers.

Response format (JSON object):
{
  "recommendations": [
    {
      "style_id": "textured_crop",
      "reason": "Ты предпочитаешь укладку вперёд и хочешь чёлку — текстурный кропп идеально подходит. Средняя длина сверху с коротким фейдом по бокам. Укладка занимает пару минут."
    },
    {
      "style_id": "crop",
      "reason": "Классический кропп — отличный выбор для тех, кто не хочет тратить много времени на укладку. Чёлка закрывает лоб, бока аккуратно подстрижены."
    }
  ]
}

FIELD REQUIREMENTS:
- style_id: MUST be one of the exact IDs from the list above
- reason: 2-3 sentences in Russian explaining why this specific haircut fits the client's SPECIFIC answers (mention their preferences!)

Return exactly this JSON structure with 2-3 recommendations. The response MUST be valid JSON without any comments or extra text."""

        # Формируем user prompt с новыми вопросами
        user_prompt = f"""Client answered the questionnaire:

- Styling direction (how they usually style): {answers.get('styling_direction', 'not specified')}
  * back: prefers styling hair backwards
  * forward: prefers hair falling forward/on forehead
  * side: prefers side-swept styles
  * none: doesn't style or varies

- Fringe/bangs preference: {answers.get('fringe_preference', 'not specified')}
  * yes: wants bangs/fringe covering forehead
  * no: prefers open forehead
  * unsure: open to suggestions

- Top length preference: {answers.get('top_length', 'not specified')}
  * short: up to 3cm
  * medium: 3-7cm
  * long: 7cm+

- Sides/back style: {answers.get('sides_style', 'not specified')}
  * skin: skin fade (very short, down to skin)
  * short_fade: low/mid fade
  * taper: taper or scissors (not too short)

- Time for styling: {answers.get('styling_time', 'not specified')}
  * minimal: 0-2 minutes (no styling)
  * moderate: 3-7 minutes
  * extended: 10+ minutes (willing to put effort)

- Hair texture: {answers.get('hair_type', 'not specified')}
  * straight: straight hair
  * wavy: wavy hair
  * curly: curly/coily hair

- Face shape: {answers.get('face_shape', 'not specified')}
  * oval, round, square, rectangular, triangle, heart

- Beard: {answers.get('beard', 'not specified')}
  * none: clean shaven
  * stubble: short stubble
  * full: medium to long beard

Based on these answers, suggest 2-3 haircut styles that BEST match the client's specific preferences.
PRIORITIZE: styling_direction, fringe_preference, top_length, sides_style, styling_time.
Use face_shape and hair_type as secondary factors.

Return ONLY the JSON object with recommendations, no other text."""

        # Валидные style_id из каталога
        valid_style_ids = {
            "fade", "textured_crop", "side_part", "slick_back", "wolf_cut",
            "taper_fade", "curtains", "mullet", "pompadour", "caesar",
            "quiff", "flow_cut", "long_crop", "classic_long", "crop",
            "undercut", "curly_volume", "messy_style", "buzz", "fringe"
        }
        
        # Маппинг style_id -> название для fallback
        style_titles = {
            "fade": "Фейд",
            "textured_crop": "Текстурный кропп",
            "side_part": "Сайд парт",
            "slick_back": "Сликбэк",
            "wolf_cut": "Wolf cut",
            "taper_fade": "Тейпер фейд",
            "curtains": "Шторы",
            "mullet": "Маллет",
            "pompadour": "Помпадур",
            "caesar": "Цезарь",
            "quiff": "Квифф",
            "flow_cut": "Стрижка flow",
            "long_crop": "Удлинённый кропп",
            "classic_long": "Классическая удлинённая",
            "crop": "Кропп",
            "undercut": "Андеркат",
            "curly_volume": "Кудри",
            "messy_style": "Небрежный стиль",
            "buzz": "Бокс",
            "fringe": "С чёлкой"
        }
        
        def get_fallback_recommendations() -> List[Dict[str, Any]]:
            """Возвращает дефолтные рекомендации при ошибке AI"""
            fallback_styles = ["fade", "textured_crop", "side_part"]
            return [
                {
                    "style_id": style_id,
                    "title": style_titles.get(style_id, style_id.replace("_", " ").title()),
                    "reason": "AI fallback recommendation - базовый вариант стрижки",
                    "confidence": 0.5
                }
                for style_id in fallback_styles
            ]

        # Вызываем Gemini API
        logger.info("HairQuizAIService: отправка запроса в Gemini")
        use_fallback = False

        try:
            content = await gemini_text_service.generate_text(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                response_format={"type": "json_object"},
                temperature=0.7,
            )

            if not content:
                logger.warning("HairQuizAIService: Gemini вернул пустой ответ, используем fallback")
                use_fallback = True
            else:
                logger.info(f"HairQuizAIService: получен ответ от модели (длина: {len(content)} символов)")

                # Парсим JSON - пытаемся несколько способов
                result = None
                try:
                    result = json.loads(content)
                except json.JSONDecodeError:
                    # Пытаемся извлечь JSON из текста (если модель вернула markdown или текст с JSON)
                    logger.warning("HairQuizAIService: прямой парсинг JSON не удался, пытаемся извлечь JSON блок")
                    import re
                    json_match = re.search(r'\{[\s\S]*\}', content)
                    if json_match:
                        try:
                            result = json.loads(json_match.group())
                        except json.JSONDecodeError:
                            logger.error(f"HairQuizAIService: не удалось извлечь JSON из ответа")
                            use_fallback = True
                    else:
                        logger.error(f"HairQuizAIService: JSON блок не найден в ответе")
                        use_fallback = True

                if not use_fallback and result:
                # Валидация структуры
                    if "recommendations" not in result:
                        logger.warning("HairQuizAIService: в ответе нет ключа 'recommendations', проверяем 'variants'")
                        if "variants" in result:
                            result["recommendations"] = [
                                {
                                    "style_id": v.get("id") or v.get("style_id", ""),
                                    "reason": v.get("description") or v.get("reason", "")
                                }
                                for v in result["variants"]
                            ]
                        else:
                            logger.warning("HairQuizAIService: нет ни 'recommendations', ни 'variants', используем fallback")
                            use_fallback = True

                    if not use_fallback:
                        if not isinstance(result.get("recommendations"), list):
                            logger.warning("HairQuizAIService: 'recommendations' не является списком, используем fallback")
                            use_fallback = True

        except GeminiTextError as e:
            logger.error(f"HairQuizAIService: ошибка Gemini: {str(e)[:200]}")
            use_fallback = True
        except Exception as e:
            logger.exception(f"HairQuizAIService: неожиданная ошибка: {str(e)[:200]}")
            use_fallback = True

        # Используем fallback если нужно
        if use_fallback:
            logger.info("HairQuizAIService: используем fallback рекомендации")
            recommendations = get_fallback_recommendations()
        else:
            # Фильтруем по валидным style_id
            recommendations = result.get("recommendations", [])
            filtered_recommendations = []
            for rec in recommendations:
                style_id = str(rec.get("style_id", "")).strip()
                if style_id in valid_style_ids:
                    filtered_recommendations.append({
                        "style_id": style_id,
                        "title": style_titles.get(style_id, style_id.replace("_", " ").title()),
                        "reason": rec.get("reason", "Рекомендация на основе ваших ответов"),
                        "confidence": rec.get("confidence", 0.8)
                    })
                else:
                    logger.warning(f"HairQuizAIService: пропущен невалидный style_id: {style_id}")

            recommendations = filtered_recommendations
            if not recommendations:
                logger.warning("HairQuizAIService: после фильтрации не осталось рекомендаций, используем fallback")
                recommendations = get_fallback_recommendations()

        logger.info(f"HairQuizAIService: возвращаем {len(recommendations)} рекомендаций (fallback={use_fallback})")

        # Преобразуем в формат для фронтенда
        items = []
        for rec in recommendations:
            style_id = rec.get("style_id", "")
            items.append({
                "style_id": style_id,
                "title": rec.get("title", style_titles.get(style_id, style_id.replace("_", " ").title())),
                "reason": rec.get("reason", ""),
                "confidence": rec.get("confidence", 0.8)
            })
        
        return {"items": items, "fallback_used": use_fallback}

    async def _enrich_with_pexels_images(
        self,
        variants: List[Dict[str, Any]]
    ) -> List[Dict[str, Any]]:
        """
        Обогащает варианты стрижек URL изображений из Pexels.
        
        Args:
            variants: Список вариантов от Gemini
        
        Returns:
            Список вариантов с добавленным полем reference_image_url (если найдено)
        """
        enriched = []
        
        for variant in variants:
            # Формируем запрос для Pexels
            reference_query = variant.get("reference_query")
            if not reference_query:
                # Fallback: собираем запрос на английском из названия
                # Используем image_prompt_en, если есть, иначе формируем простой запрос
                image_prompt = variant.get("image_prompt_en", "")
                if image_prompt:
                    # Извлекаем ключевые слова из промпта (первые 3-5 слов)
                    words = image_prompt.lower().split()[:5]
                    reference_query = "male " + " ".join(words) + ", barbershop"
                else:
                    # Минимальный fallback на английском
                    reference_query = "male haircut, barbershop, front view"
            
            # Ищем изображение
            try:
                image_url = await search_haircut_image(reference_query)
                if image_url:
                    variant["reference_image_url"] = image_url
                    logger.debug(
                        f"HairQuizAIService: найдено изображение для варианта '{variant.get('title', 'unknown')}'"
                    )
                else:
                    variant["reference_image_url"] = None
            except Exception as e:
                logger.warning(
                    f"HairQuizAIService: ошибка при поиске изображения для '{variant.get('title', 'unknown')}': {e}"
                )
                variant["reference_image_url"] = None
            
            enriched.append(variant)
        
        return enriched


# Глобальный экземпляр
hair_quiz_ai_service = HairQuizAIService()

