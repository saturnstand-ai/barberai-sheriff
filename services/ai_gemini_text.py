"""
Сервис для текстовых AI-запросов через Gemini
Используется для подбора стилей, AI-ассистента и FAQ
"""

import json
import logging
import asyncio
from typing import Optional, Dict, Any, List

from google import genai
from google.genai import types
from config import config

logger = logging.getLogger(__name__)


class GeminiTextError(Exception):
    """Ошибка при работе с Gemini text API"""
    pass


class GeminiTextService:
    """
    Сервис для текстовых запросов к Gemini.
    Используется для подбора стилей и AI-ассистента.
    """

    def __init__(self) -> None:
        self._api_key = config.GOOGLE_API_KEY
        self._model = "gemini-2.0-flash-exp"
        self._fallback_model = "gemini-2.0-flash"

        if not self._api_key:
            logger.warning(
                "GeminiTextService: GOOGLE_API_KEY не задан – сервис работать не будет"
            )
        else:
            try:
                self._client = genai.Client(api_key=self._api_key)
                logger.info(
                    f"GeminiTextService: инициализирован (модель: {self._model})"
                )
            except Exception as e:
                logger.error(f"GeminiTextService: ошибка инициализации: {e}")
                self._client = None

    async def generate_text(
        self,
        system_prompt: str,
        user_prompt: str,
        response_format: Optional[Dict[str, Any]] = None,
        temperature: float = 0.7,
    ) -> str:
        """
        Генерирует текст через Gemini.
        
        Args:
            system_prompt: Системный промпт
            user_prompt: Пользовательский промпт
            response_format: Опциональный формат ответа (например, {"type": "json_object"})
            temperature: Температура генерации (0.0-1.0)
        
        Returns:
            str: Сгенерированный текст
        
        Raises:
            GeminiTextError: при ошибках API
        """
        if not self._api_key or not self._client:
            raise GeminiTextError("Gemini API key не настроен")

        try:
            # Формируем полный промпт
            full_prompt = f"{system_prompt}\n\n{user_prompt}"

            # Настройки генерации
            generation_config = types.GenerateContentConfig(
                temperature=temperature,
            )
            
            if response_format and response_format.get("type") == "json_object":
                generation_config.response_mime_type = "application/json"

            logger.info(
                f"GeminiTextService: отправка запроса (модель: {self._model})"
            )

            def _call_model(model_name: str):
                return self._client.models.generate_content(
                    model=model_name,
                    contents=full_prompt,
                    config=generation_config,
                )

            loop = asyncio.get_running_loop()
            try:
                response = await loop.run_in_executor(None, lambda: _call_model(self._model))
            except Exception as e:
                err_str = str(e).lower()
                is_not_found = (
                    "notfound" in err_str
                    or "not found" in err_str
                    or "404" in err_str
                    or "model" in err_str and "not" in err_str and "found" in err_str
                )
                if self._fallback_model and self._fallback_model != self._model and is_not_found:
                    logger.warning(
                        "GeminiTextService: primary model unavailable, retrying with fallback model"
                    )
                    response = await loop.run_in_executor(None, lambda: _call_model(self._fallback_model))
                else:
                    raise

            if not response or not response.text:
                raise GeminiTextError("Gemini вернул пустой ответ")

            result = response.text.strip()
            logger.info(f"GeminiTextService: получен ответ (длина: {len(result)} символов)")

            return result

        except Exception as e:
            # Логируем только краткую техническую информацию без API ключа
            error_msg = str(e)
            # Убираем чувствительную информацию из логов
            if "api_key" in error_msg.lower() or "key" in error_msg.lower():
                logger.error("GeminiTextService: ошибка при запросе (детали скрыты)")
            else:
                logger.error(f"GeminiTextService: ошибка при запросе: {error_msg[:200]}")
            raise GeminiTextError("Извините, не получилось подключиться к AI. Попробуйте ещё раз чуть позже.")


# Глобальный экземпляр
gemini_text_service = GeminiTextService()

