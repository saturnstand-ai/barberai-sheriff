"""
Сервис AI-FAQ для ответов на вопросы о стрижках и уходе через Gemini
Поддерживает:
- Текстовые консультации
- Vision (анализ фото)
- Память диалога по user_id
"""

import logging
import io
import base64
from typing import Optional, List, Dict, Any
from collections import defaultdict
from datetime import datetime, timedelta

from PIL import Image
from google import genai
from google.genai import types

from config import config
from services.ai_gemini_text import gemini_text_service, GeminiTextError

logger = logging.getLogger(__name__)

# Максимальное количество сообщений в памяти на сессию (для Mini App)
MAX_MEMORY_MESSAGES = 10

# Время жизни памяти (минуты для сессий, часы для user_id fallback)
MEMORY_TTL_MINUTES = 60
MEMORY_TTL_HOURS = 24


class HairFaqAIError(Exception):
    """Ошибка при работе с AI-FAQ"""
    pass


class ConversationMemory:
    """
    Простое хранилище памяти диалогов по session_id (приоритет) или user_id (fallback).
    In-memory реализация с TTL.
    Сессии живут 60 минут, user_id fallback - 24 часа.
    """
    
    def __init__(self, max_messages: int = MAX_MEMORY_MESSAGES):
        self._storage: Dict[str, Dict[str, Any]] = defaultdict(lambda: {
            "messages": [],
            "last_updated": datetime.utcnow(),
            "is_session": False,
            "last_questions": []  # Для anti-loop detection
        })
        self._max_messages = max_messages
    
    def add_message(self, key: str, role: str, content: str, has_images: bool = False, is_session: bool = False):
        """Добавляет сообщение в память"""
        self._cleanup_expired()
        
        entry = self._storage[key]
        entry["messages"].append({
            "role": role,
            "content": content,
            "has_images": has_images,
            "timestamp": datetime.utcnow().isoformat()
        })
        entry["last_updated"] = datetime.utcnow()
        entry["is_session"] = is_session
        
        # Для user вопросов сохраняем в last_questions (для anti-loop)
        if role == "user":
            normalized = self._normalize_question(content)
            entry["last_questions"].append(normalized)
            # Храним только последние 3 вопроса
            if len(entry["last_questions"]) > 3:
                entry["last_questions"] = entry["last_questions"][-3:]
        
        # Ограничиваем количество сообщений
        if len(entry["messages"]) > self._max_messages:
            entry["messages"] = entry["messages"][-self._max_messages:]
    
    def _normalize_question(self, question: str) -> str:
        """Нормализует вопрос для сравнения (lowercase, trim, убирает пунктуацию)"""
        import re
        normalized = question.lower().strip()
        normalized = re.sub(r'[^\w\s]', '', normalized)  # Убираем пунктуацию
        normalized = re.sub(r'\s+', ' ', normalized)  # Множественные пробелы в один
        return normalized
    
    def is_loop_detected(self, key: str) -> bool:
        """Проверяет, повторяет ли пользователь один и тот же вопрос 2 раза подряд"""
        if key not in self._storage:
            return False
        
        last_questions = self._storage[key].get("last_questions", [])
        if len(last_questions) < 2:
            return False
        
        # Проверяем последние 2 вопроса
        return last_questions[-1] == last_questions[-2]
    
    def get_history(self, key: str) -> List[Dict[str, Any]]:
        """Возвращает историю сообщений по ключу (session_id или user_id)"""
        self._cleanup_expired()
        
        if key not in self._storage:
            return []
        
        return self._storage[key]["messages"]
    
    def clear(self, key: str):
        """Очищает память по ключу"""
        if key in self._storage:
            del self._storage[key]
    
    def _cleanup_expired(self):
        """Удаляет устаревшие записи (разные TTL для сессий и user_id)"""
        now = datetime.utcnow()
        expired = []
        
        for key, data in self._storage.items():
            is_session = data.get("is_session", False)
            ttl = timedelta(minutes=MEMORY_TTL_MINUTES) if is_session else timedelta(hours=MEMORY_TTL_HOURS)
            
            if now - data["last_updated"] > ttl:
                expired.append(key)
        
        for key in expired:
            del self._storage[key]


# Глобальное хранилище памяти
conversation_memory = ConversationMemory()


class HairFaqAIService:
    """
    Сервис для ответов на вопросы о стрижках и уходе через Gemini.
    Поддерживает текстовые консультации, vision и память диалога.
    """

    def __init__(self) -> None:
        self._client: Optional[genai.Client] = None
        if config.GOOGLE_API_KEY:
            try:
                self._client = genai.Client(api_key=config.GOOGLE_API_KEY)
                logger.info("HairFaqAIService: Gemini client initialized with vision support")
            except Exception as e:
                logger.error(f"HairFaqAIService: client initialization error: {e}")
        else:
            logger.warning("HairFaqAIService: GOOGLE_API_KEY not set")
        
        # Модель для vision (gemini-2.0-flash поддерживает изображения)
        self._vision_model = "gemini-2.0-flash"
        logger.info("HairFaqAIService: инициализирован (использует Gemini с vision)")

    async def answer(
        self,
        question: str,
        *,
        face_shape: Optional[str] = None,
        hair_type: Optional[str] = None,
        user_id: Optional[str] = None,
        session_id: Optional[str] = None,
        images: Optional[List[bytes]] = None,
    ) -> str:
        """
        Отвечает на вопрос пользователя о стрижках и уходе.
        Поддерживает vision (анализ фото) и память диалога.
        
        Args:
            question: Вопрос пользователя на русском языке
            face_shape: Форма лица из справочника (опционально)
            hair_type: Тип волос из справочника (опционально)
            user_id: ID пользователя для памяти диалога (fallback, опционально)
            session_id: ID сессии Mini App (приоритет над user_id, опционально)
            images: Список изображений в bytes (опционально, до 3 штук)
        
        Returns:
            str: Ответ на русском языке
        
        Raises:
            HairFaqAIError: при ошибках API или парсинга
        """
        # Определяем ключ для памяти: session_id приоритетнее user_id
        memory_key = session_id if session_id else user_id
        is_session = bool(session_id)
        
        has_images = images and len(images) > 0
        
        # Если есть изображения, используем vision API
        if has_images and self._client:
            return await self._answer_with_vision(
                question=question,
                images=images,
                face_shape=face_shape,
                hair_type=hair_type,
                memory_key=memory_key,
                is_session=is_session,
            )
        
        # Иначе используем текстовый API с памятью
        return await self._answer_text_only(
            question=question,
            face_shape=face_shape,
            hair_type=hair_type,
            memory_key=memory_key,
            is_session=is_session,
        )
    
    async def _answer_with_vision(
        self,
        question: str,
        images: List[bytes],
        face_shape: Optional[str] = None,
        hair_type: Optional[str] = None,
        memory_key: Optional[str] = None,
        is_session: bool = False,
    ) -> str:
        """Отвечает на вопрос с анализом изображений через Gemini Vision"""
        import asyncio
        
        if not self._client:
            raise HairFaqAIError("Gemini client not initialized")
        
        # System prompt для vision
        system_prompt = """You are an experienced barber and consultant for men's haircuts and grooming.
You can analyze photos to help with haircut recommendations.

Your role: Answer questions about haircuts, face shapes, hair types, and basic hair care.
When analyzing photos, you can:
- Determine face shape from the photo
- Assess hair type and texture
- Recommend suitable haircuts based on the person's features
- Suggest styling tips

IMPORTANT RULES:
- ALL answers MUST be in Russian.
- Be specific when analyzing photos - describe what you see and give concrete recommendations.
- Focus on haircuts, face shapes, hair types, and basic care.
- Keep answers helpful and professional.
- If the photo quality is poor or face is not visible, politely ask for a better photo."""

        # Формируем контекст
        context_parts = []
        if face_shape:
            context_parts.append(f"User's face shape: {face_shape}")
        if hair_type:
            context_parts.append(f"User's hair type: {hair_type}")
        
        # Добавляем историю диалога если есть
        history_context = ""
        if memory_key:
            history = conversation_memory.get_history(memory_key)
            if history:
                history_lines = []
                for msg in history[-6:]:  # Последние 6 сообщений для контекста
                    role_label = "User" if msg["role"] == "user" else "Assistant"
                    history_lines.append(f"{role_label}: {msg['content'][:200]}")
                history_context = "\n\nPrevious conversation:\n" + "\n".join(history_lines)
        
        context_str = ""
        if context_parts:
            context_str = "\n\nUser context:\n" + "\n".join(context_parts)
        
        user_prompt = f"""User question (in Russian): {question}{context_str}{history_context}

Analyze the attached photo(s) and answer the question in Russian. Be specific and helpful."""

        # Подготавливаем изображения
        image_parts = []
        for i, img_bytes in enumerate(images[:3]):  # Максимум 3 изображения
            try:
                # Валидируем и конвертируем изображение
                img = Image.open(io.BytesIO(img_bytes)).convert('RGB')
                # Уменьшаем если слишком большое
                max_size = 1024
                if max(img.size) > max_size:
                    img.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
                
                # Конвертируем в JPEG bytes
                output = io.BytesIO()
                img.save(output, format='JPEG', quality=85)
                jpeg_bytes = output.getvalue()
                
                image_parts.append(types.Part.from_bytes(data=jpeg_bytes, mime_type="image/jpeg"))
                logger.debug(f"HairFaqAIService: prepared image {i+1}, size={len(jpeg_bytes)} bytes")
            except Exception as e:
                logger.warning(f"HairFaqAIService: failed to process image {i+1}: {e}")
        
        if not image_parts:
            # Если не удалось обработать изображения, fallback на текстовый режим
            return await self._answer_text_only(question, face_shape, hair_type, memory_key, is_session)
        
        # Строим contents для Gemini
        contents = [
            types.Content(
                role="user",
                parts=[
                    types.Part.from_text(text=system_prompt),
                    types.Part.from_text(text=user_prompt),
                    *image_parts,
                ]
            )
        ]
        
        logger.info(f"HairFaqAIService: sending vision request with {len(image_parts)} image(s)")
        
        try:
            loop = asyncio.get_running_loop()
            resp = await loop.run_in_executor(
                None,
                lambda: self._client.models.generate_content(
                    model=self._vision_model,
                    contents=contents,
                    config=types.GenerateContentConfig(
                        temperature=0.7,
                        top_p=0.9,
                        candidate_count=1,
                    )
                )
            )
            
            # Извлекаем текст из ответа
            if not resp.candidates:
                raise HairFaqAIError("Gemini вернул пустой ответ")
            
            answer = ""
            for part in resp.candidates[0].content.parts:
                if hasattr(part, 'text') and part.text:
                    answer += part.text
            
            if not answer:
                raise HairFaqAIError("Gemini вернул пустой ответ")
            
            answer = answer.strip()
            
            # Сохраняем в память
            if memory_key:
                conversation_memory.add_message(memory_key, "user", question, has_images=True, is_session=is_session)
                conversation_memory.add_message(memory_key, "assistant", answer, is_session=is_session)
            
            logger.info(f"HairFaqAIService: vision response received (length: {len(answer)})")
            return answer
            
        except HairFaqAIError:
            raise
        except Exception as e:
            logger.error(f"HairFaqAIService: vision error: {str(e)[:200]}")
            raise HairFaqAIError("Извините, не получилось проанализировать фото. Попробуйте ещё раз.")
    
    async def _answer_text_only(
        self,
        question: str,
        face_shape: Optional[str] = None,
        hair_type: Optional[str] = None,
        memory_key: Optional[str] = None,
        is_session: bool = False,
    ) -> str:
        """Отвечает на вопрос без изображений (текстовый режим с памятью)"""
        
        # Проверяем anti-loop (повтор вопроса 2 раза подряд)
        is_loop = False
        if memory_key:
            is_loop = conversation_memory.is_loop_detected(memory_key)
        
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
- Be friendly and professional.
- Remember the conversation context and refer to previous messages when relevant."""

        # Формируем user prompt с контекстом
        context_parts = []
        if face_shape:
            context_parts.append(f"Face shape: {face_shape}")
        if hair_type:
            context_parts.append(f"Hair type: {hair_type}")
        
        # Добавляем историю диалога если есть
        history_context = ""
        if memory_key:
            history = conversation_memory.get_history(memory_key)
            if history:
                history_lines = []
                for msg in history[-10:]:  # Последние 10 сообщений
                    role_label = "User" if msg["role"] == "user" else "Assistant"
                    content = msg['content'][:300]  # Ограничиваем длину
                    if msg.get("has_images"):
                        content = "[sent photo] " + content
                    history_lines.append(f"{role_label}: {content}")
                history_context = "\n\nConversation history:\n" + "\n".join(history_lines)
        
        context_str = ""
        if context_parts:
            context_str = f"\n\nAdditional context:\n" + "\n".join(context_parts)

        # Если обнаружен loop - специальный промпт для краткого резюме + 1 уточняющий вопрос
        if is_loop:
            user_prompt = f"""User question (in Russian): {question}{context_str}{history_context}

IMPORTANT: The user is repeating the same question. This means they need clarification.
Respond in Russian with:
1. A brief summary (1-3 sentences) of what you already explained
2. ONE specific clarifying question to help them better

Format:
Коротко: [краткое резюме]
Уточни, пожалуйста: [один конкретный вопрос]

Keep it SHORT and focused. Do NOT repeat long explanations."""
        else:
            user_prompt = f"""User question (in Russian): {question}{context_str}{history_context}

Answer the question in Russian, focusing on haircuts, face shapes, hair types, and basic care. Keep it concise and helpful. Consider the conversation history if relevant."""

        # Вызываем Gemini API
        logger.info("HairFaqAIService: отправка текстового запроса в Gemini")

        try:
            answer = await gemini_text_service.generate_text(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                temperature=0.7,
            )

            if not answer:
                raise HairFaqAIError("Gemini вернул пустой ответ")

            answer = answer.strip()
            
            # Сохраняем в память
            if memory_key:
                conversation_memory.add_message(memory_key, "user", question, is_session=is_session)
                conversation_memory.add_message(memory_key, "assistant", answer, is_session=is_session)

            logger.info(f"HairFaqAIService: получен ответ от модели (длина: {len(answer)} символов, loop_detected: {is_loop})")

            return answer

        except GeminiTextError as e:
            logger.error(f"HairFaqAIService: ошибка Gemini: {str(e)[:200]}")
            raise HairFaqAIError("Извините, не получилось подключиться к AI. Попробуйте ещё раз чуть позже.")
        except HairFaqAIError:
            raise
        except Exception as e:
            logger.exception(f"HairFaqAIService: неожиданная ошибка: {str(e)[:200]}")
            raise HairFaqAIError("Извините, не получилось подключиться к AI. Попробуйте ещё раз чуть позже.")
    
    def clear_memory(self, user_id: str) -> bool:
        """Очищает память диалога для пользователя"""
        try:
            conversation_memory.clear(user_id)
            logger.info(f"HairFaqAIService: memory cleared for user {user_id}")
            return True
        except Exception as e:
            logger.error(f"HairFaqAIService: failed to clear memory: {e}")
            return False


# Глобальный экземпляр
hair_faq_ai_service = HairFaqAIService()

