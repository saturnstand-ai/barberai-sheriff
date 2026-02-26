"""
Обработчик примерки причёски через AI
"""
import asyncio
import logging
import json
from typing import List, Dict

from aiogram import Router, F
from aiogram.exceptions import TelegramBadRequest
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.types import (
    Message,
    CallbackQuery,
    InlineKeyboardMarkup,
    InlineKeyboardButton,
    BufferedInputFile,
)

from config import config
from services.ai_images import ai_images_service, AIImagesError
from services.repo import db  # если не используется – можно убрать, но не режу
from services.utils import RateLimiter

logger = logging.getLogger(__name__)

router = Router(name="hairstyle_ai")

# Rate limiter для AI запросов
rate_limiter = RateLimiter(seconds=config.RATE_LIMIT_SECONDS)

# Semaphore для ограничения параллельных генераций через бот (защита RAM/CPU)
# Отдельный лимит от веб-приложения (но ресурсы общие)
BOT_GENERATION_SEMAPHORE = asyncio.Semaphore(3)


class HairstyleStates(StatesGroup):
    """Состояния FSM для примерки причёски"""

    choosing_style = State()
    uploading_photo = State()


def load_styles() -> List[Dict]:
    """Загрузка стилей из JSON"""
    try:
        with open(config.STYLES_JSON, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as e:
        logger.error(f"Ошибка загрузки стилей: {e}")
        return []


def get_styles_keyboard() -> InlineKeyboardMarkup:
    """Клавиатура выбора стиля"""
    styles = load_styles()
    buttons = []

    for style in styles:
        buttons.append(
            [
                InlineKeyboardButton(
                    text=style["title"],
                    callback_data=f"style:{style['id']}",
                )
            ]
        )

    buttons.append(
        [InlineKeyboardButton(text="❌ Отмена", callback_data="style:cancel")]
    )

    return InlineKeyboardMarkup(inline_keyboard=buttons)


def get_retry_keyboard(style_id: str) -> InlineKeyboardMarkup:
    """Клавиатура после получения результата"""
    buttons = [
        [
            InlineKeyboardButton(
                text="🔄 Повторить",
                callback_data=f"retry:{style_id}",
            )
        ],
        [
            InlineKeyboardButton(
                text="✨ Другой стиль",
                callback_data="style:new",
            )
        ],
        [
            InlineKeyboardButton(
                text="🏠 Главное меню",
                callback_data="style:menu",
            )
        ],
    ]
    return InlineKeyboardMarkup(inline_keyboard=buttons)


@router.message(F.text == "🧠 Примерить причёску (AI)")
async def start_hairstyle_try(message: Message, state: FSMContext):
    """Начало процесса примерки причёски"""
    await state.clear()

    text = (
        "✨ <b>Примерка причёски с AI</b>\n\n"
        "Загрузи своё фото и посмотри, как на тебе будут смотреться разные стили стрижек!\n\n"
        "Выбери стиль из списка ниже:"
    )

    await message.answer(
        text,
        reply_markup=get_styles_keyboard(),
        parse_mode="HTML",
    )
    await state.set_state(HairstyleStates.choosing_style)


@router.callback_query(F.data.startswith("style:"))
async def process_style_choice(callback: CallbackQuery, state: FSMContext):
    """Обработка выбора стиля"""
    await callback.answer()

    action = callback.data.split(":", 1)[1]

    # Хелпер: безопасно редактировать текст, если нельзя – просто отправить новое сообщение
    async def safe_edit_or_answer(text: str, **kwargs):
        try:
            if callback.message.text:
                return await callback.message.edit_text(text, **kwargs)
            # если это фото/медиа без текста – сразу падаем в except
            raise TelegramBadRequest("no text in message")
        except TelegramBadRequest:
            return await callback.message.answer(text, **kwargs)

    if action == "cancel":
        await state.clear()
        await safe_edit_or_answer("❌ Примерка отменена")
        return

    if action == "new":
        await safe_edit_or_answer(
            "✨ Выбери новый стиль:",
            reply_markup=get_styles_keyboard(),
        )
        await state.set_state(HairstyleStates.choosing_style)
        return

    if action == "menu":
        await state.clear()
        await safe_edit_or_answer("🏠 Возвращаюсь в главное меню")
        return

    # Сохраняем выбранный стиль
    styles = load_styles()
    selected_style = next((s for s in styles if s["id"] == action), None)

    if not selected_style:
        await safe_edit_or_answer("❌ Стиль не найден")
        return

    await state.update_data(style=selected_style)

    text = (
        f"✅ Выбран стиль: <b>{selected_style['title']}</b>\n\n"
        f"📸 Теперь отправь своё фото (селфи)\n\n"
        f"<i>Требования:</i>\n"
        f"• Формат: JPG или PNG\n"
        f"• Размер: до {config.MAX_IMAGE_SIZE_MB} МБ\n"
        f"• Лицо должно быть хорошо видно\n"
        f"• Желательно нейтральное освещение"
    )

    await safe_edit_or_answer(text, parse_mode="HTML")
    await state.set_state(HairstyleStates.uploading_photo)


@router.callback_query(F.data.startswith("retry:"))
async def process_retry(callback: CallbackQuery, state: FSMContext):
    """Повтор обработки с тем же стилем"""
    await callback.answer()

    style_id = callback.data.split(":", 1)[1]
    styles = load_styles()
    selected_style = next((s for s in styles if s["id"] == style_id), None)

    if not selected_style:
        await callback.message.answer("❌ Стиль не найден")
        return

    await state.update_data(style=selected_style)

    text = (
        f"🔄 Повторная примерка стиля <b>{selected_style['title']}</b>\n\n"
        f"📸 Отправь фото:"
    )

    await callback.message.answer(text, parse_mode="HTML")
    await state.set_state(HairstyleStates.uploading_photo)


@router.message(HairstyleStates.uploading_photo, F.photo)
async def process_photo(message: Message, state: FSMContext):
    """Обработка загруженного фото"""
    user_id = message.from_user.id

    # Проверка rate limit
    if not rate_limiter.is_allowed(user_id):
        wait_time = rate_limiter.get_wait_time(user_id)
        await message.answer(
            f"⏳ Пожалуйста, подождите ещё {wait_time} сек. перед следующей примеркой.\n"
            f"Это ограничение помогает экономить ресурсы AI."
        )
        return

    # Получаем данные состояния
    data = await state.get_data()
    selected_style = data.get("style")

    if not selected_style:
        await message.answer("❌ Ошибка: стиль не выбран")
        return

    # Показываем прогресс
    progress_msg = await message.answer(
        "⏳ <b>Обрабатываю фото...</b>\n\n"
        "Это может занять до 30 секунд.\n"
        "Пожалуйста, подождите...",
        parse_mode="HTML",
    )

    try:
        # Скачиваем фото
        photo = message.photo[-1]  # Берём самое большое
        file_obj = await message.bot.download(photo.file_id)
        
        # Читаем байты (download возвращает BytesIO)
        if hasattr(file_obj, 'read'):
            image_bytes = file_obj.read()
        else:
            # Если это уже bytes
            image_bytes = file_obj
            
        if not image_bytes:
            await message.answer("❌ Не удалось загрузить фото. Попробуйте ещё раз.")
            return
        
        # Проверяем размер изображения
        if len(image_bytes) > config.MAX_IMAGE_SIZE_BYTES:
            try:
                await progress_msg.edit_text(
                    f"❌ Файл слишком большой ({len(image_bytes) // 1024 // 1024} МБ).\n"
                    f"Максимальный размер: {config.MAX_IMAGE_SIZE_MB} МБ.\n\n"
                    f"Сожмите фото и попробуйте ещё раз."
                )
            except TelegramBadRequest:
                await message.answer(
                    f"❌ Файл слишком большой ({len(image_bytes) // 1024 // 1024} МБ).\n"
                    f"Максимальный размер: {config.MAX_IMAGE_SIZE_MB} МБ."
                )
            return

        # Обновляем rate limiter
        rate_limiter.update(user_id)

        # Вызываем AI сервис с ограничением конкурентности
        async with BOT_GENERATION_SEMAPHORE:
            result_bytes = await ai_images_service.edit_hair_style(
                image_bytes=image_bytes,
                style_prompt=selected_style["prompt_hint"],
                style_title=selected_style["title"],
            )

        # Удаляем сообщение о прогрессе
        try:
            await progress_msg.delete()
        except TelegramBadRequest:
            pass

        # Готовим файл для Telegram
        photo_file = BufferedInputFile(
            result_bytes,
            filename="haircut.png",
        )

        caption = (
            f"✨ <b>Стиль: {selected_style['title']}</b>\n\n"
            f"Вот как это может выглядеть на тебе!"
        )

        await message.answer_photo(
            photo=photo_file,
            caption=caption,
            parse_mode="HTML",
            reply_markup=get_retry_keyboard(selected_style["id"]),
        )

        logger.info(
            "Пользователь %s примерил стиль %s",
            user_id,
            selected_style["title"],
        )

    except AIImagesError as e:
        # Пытаемся обновить прогресс-сообщение, если оно ещё существует
        try:
            await progress_msg.edit_text(
                f"❌ Ошибка обработки: {e}\n\n"
                f"Попробуйте другое фото или повторите позже."
            )
        except TelegramBadRequest:
            await message.answer(
                f"❌ Ошибка обработки: {e}\n\n"
                f"Попробуйте другое фото или повторите позже."
            )
        logger.error("AI Images Error для пользователя %s: %s", user_id, e)

    except Exception as e:
        try:
            await progress_msg.edit_text(
                "❌ Произошла непредвиденная ошибка.\n"
                "Попробуйте ещё раз позже."
            )
        except TelegramBadRequest:
            await message.answer(
                "❌ Произошла непредвиденная ошибка.\n"
                "Попробуйте ещё раз позже."
            )
        logger.error("Неожиданная ошибка обработки фото: %s", e, exc_info=True)

    finally:
        await state.clear()


@router.message(HairstyleStates.uploading_photo)
async def invalid_photo_format(message: Message):
    """Обработка неправильного формата"""
    await message.answer(
        "❌ Пожалуйста, отправьте фото (не файл).\n\n"
        "Используйте функцию отправки фото в Telegram."
    )
