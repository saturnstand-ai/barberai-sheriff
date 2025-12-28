"""
Сервис AI-FAQ для ответов на вопросы о стрижках и уходе через Gemini
Используется для текстовых консультаций (не генерация изображений)
"""

import logging
from typing import Optional

from services.ai_gemini_text import gemini_text_service, GeminiTextError

logger = logging.getLogger(__name__)


class HairFaqAIError(Exception):
    """Ошибка при работе с AI-FAQ"""
    pass


class HairFaqAIService:
    """
    Сервис для ответов на вопросы о стрижках и уходе через Gemini.
    Используется для текстовых консультаций.
    """

    def __init__(self) -> None:
        logger.info("HairFaqAIService: инициализирован (использует Gemini)")

    async def answer(
        self,
        question: str,
        *,
        face_shape: Optional[str] = None,
        hair_type: Optional[str] = None,
    ) -> str:
        """
        Отвечает на вопрос пользователя о стрижках и уходе.
        
        Args:
            question: Вопрос пользователя на русском языке
            face_shape: Форма лица из справочника (опционально)
            hair_type: Тип волос из справочника (опционально)
        
        Returns:
            str: Ответ на русском языке
        
        Raises:
            HairFaqAIError: при ошибках API или парсинга
        """

        # Формируем system prompt
        system_prompt = """You are an experienced barber and consultant for men's haircuts and grooming.

Your role: Answer questions about haircuts, face shapes, hair types, and basic hair care in a friendly, professional manner.

IMPORTANT RULES:
- ALL answers to the user MUST be in Russian.
- Focus ONLY on:
  * Face shapes and how to determine them
  * Hair types and how to understand them
  * Matching men's haircuts/beards to face shape and hair type
  * Basic hair care (shampoos, conditioners, how to dry, how to style)
- Do NOT discuss:
  * Medicine, medications, trichology (only basic care tips: washing, drying, not overheating, basic styling)
  * Chemical recipes or invasive procedures
  * Topics unrelated to haircuts/grooming (politics, medicine, finance) - gently redirect to haircuts/care
- Keep answers concise but informative (2-4 sentences typically).
- Be friendly and professional."""

        # Формируем user prompt с контекстом
        context_parts = []
        if face_shape:
            context_parts.append(f"Face shape: {face_shape}")
        if hair_type:
            context_parts.append(f"Hair type: {hair_type}")
        
        context_str = ""
        if context_parts:
            context_str = f"\n\nAdditional context:\n" + "\n".join(context_parts)

        user_prompt = f"""User question (in Russian): {question}{context_str}

Answer the question in Russian, focusing on haircuts, face shapes, hair types, and basic care. Keep it concise and helpful."""

        # Вызываем Gemini API
        logger.info("HairFaqAIService: отправка запроса в Gemini")

        try:
            answer = await gemini_text_service.generate_text(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                temperature=0.7,
            )

            if not answer:
                raise HairFaqAIError("Gemini вернул пустой ответ")

            logger.info(f"HairFaqAIService: получен ответ от модели (длина: {len(answer)} символов)")

            return answer.strip()

        except GeminiTextError as e:
            logger.error(f"HairFaqAIService: ошибка Gemini: {str(e)[:200]}")
            raise HairFaqAIError("Извините, не получилось подключиться к AI. Попробуйте ещё раз чуть позже.")
        except HairFaqAIError:
            raise
        except Exception as e:
            logger.exception(f"HairFaqAIService: неожиданная ошибка: {str(e)[:200]}")
            raise HairFaqAIError("Извините, не получилось подключиться к AI. Попробуйте ещё раз чуть позже.")


# Глобальный экземпляр
hair_faq_ai_service = HairFaqAIService()

