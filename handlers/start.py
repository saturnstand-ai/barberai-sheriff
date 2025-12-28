"""
Обработчик команды /start и главного меню
"""
import os
import logging
from aiogram import Router, F
from aiogram.filters import CommandStart, Command
from aiogram.types import (
    Message, 
    CallbackQuery,
    ReplyKeyboardMarkup, 
    KeyboardButton,
    InlineKeyboardMarkup,
    InlineKeyboardButton,
    WebAppInfo,
)
from aiogram.fsm.context import FSMContext

from services.repo import db
from config import config

# URL Mini App (можно переопределить через переменную окружения)
MINIAPP_URL = os.getenv("MINIAPP_URL", "https://sheriff24.ru")

# Добавляем version для cache busting
MINIAPP_URL_WITH_VERSION = f"{MINIAPP_URL}?v={config.APP_VERSION}"

logger = logging.getLogger(__name__)

router = Router(name='start')


def get_main_menu_keyboard() -> ReplyKeyboardMarkup:
    """Главное меню бота (Reply Keyboard для быстрого доступа)"""
    keyboard = [
        [KeyboardButton(text="🧠 Примерить причёску (AI)")],
        [KeyboardButton(text="🎯 Подбор стиля")],
        [KeyboardButton(text="🗓 Записаться онлайн")],
        [KeyboardButton(text="🛍 Магазин ухода")],
        [KeyboardButton(text="💰 Баланс кэшбэка")]
    ]
    return ReplyKeyboardMarkup(
        keyboard=keyboard,
        resize_keyboard=True,
        input_field_placeholder="Выберите действие..."
    )


def get_welcome_inline_keyboard() -> InlineKeyboardMarkup:
    """Inline-кнопки для приветственного сообщения с Mini App — компактный вариант"""
    buttons = [
        # Главная кнопка — примерка
        [InlineKeyboardButton(
            text="✨ Примерить причёску",
            web_app=WebAppInfo(url=f"{MINIAPP_URL_WITH_VERSION}&tab=studio")
        )],
        # Вторая строка — квиз и магазин
        [
            InlineKeyboardButton(
                text="🎯 Квиз",
                web_app=WebAppInfo(url=f"{MINIAPP_URL_WITH_VERSION}&tab=quiz")
            ),
            InlineKeyboardButton(
                text="🛒 Магазин",
                web_app=WebAppInfo(url=f"{MINIAPP_URL_WITH_VERSION}&tab=shop")
            ),
        ],
        # Третья строка — поддержка
        [InlineKeyboardButton(
            text="💬 Поддержка",
            callback_data="menu:support"
        )],
    ]
    return InlineKeyboardMarkup(inline_keyboard=buttons)


@router.message(CommandStart())
async def cmd_start(message: Message, state: FSMContext):
    """Обработчик команды /start — компактное приветствие"""
    # Сбрасываем состояние
    await state.clear()
    
    # Регистрируем/обновляем пользователя
    user = message.from_user
    await db.get_or_create_user(
        tg_id=user.id,
        first_name=user.first_name,
        username=user.username
    )
    
    # Компактное приветствие (4-6 строк)
    welcome_text = (
        f"👋 Привет, {user.first_name or 'друг'}!\n\n"
        f"Я — <b>Sheriff AI</b>. Помогу подобрать стрижку:\n"
        f"1️⃣ Загрузи фото → 2️⃣ Выбери стиль → 3️⃣ Смотри результат\n\n"
        f"Жми кнопку ниже 👇"
    )
    
    # Отправляем inline-кнопки (без второго сообщения)
    await message.answer(
        welcome_text,
        reply_markup=get_welcome_inline_keyboard(),
        parse_mode="HTML"
    )
    
    logger.info(f"Пользователь {user.id} ({user.username}) запустил бота")


@router.message(Command("balance"))
@router.message(F.text == "💰 Баланс кэшбэка")
async def cmd_balance(message: Message):
    """Показать баланс кэшбэка"""
    user_id = message.from_user.id
    cashback = await db.get_cashback(user_id)
    
    text = (
        f"💰 <b>Ваш баланс кэшбэка</b>\n\n"
        f"Накоплено: <b>{cashback} баллов</b>\n\n"
        f"Вы получаете 5% от каждого заказа в магазине ухода!\n"
        f"Баллы можно будет использовать для скидок (функция в разработке)."
    )
    
    await message.answer(text, parse_mode="HTML")


@router.message(Command("menu"))
async def cmd_menu(message: Message, state: FSMContext):
    """Вернуться в главное меню"""
    await state.clear()
    await message.answer(
        "📱 Главное меню:",
        reply_markup=get_main_menu_keyboard()
    )


@router.message(F.text == "🎯 Подбор стиля")
async def cmd_quiz_style(message: Message):
    """Подбор стиля — открывает Mini App на вкладке квиза"""
    text = (
        "🎯 <b>Подбор стиля</b>\n\n"
        "Ответь на несколько вопросов, и AI подберёт идеальную стрижку под твои особенности.\n\n"
        "Нажми кнопку ниже, чтобы начать:"
    )
    
    keyboard = InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(
            text="🚀 Начать подбор",
            web_app=WebAppInfo(url=f"{MINIAPP_URL_WITH_VERSION}&tab=quiz")
        )]
    ])
    
    await message.answer(text, reply_markup=keyboard, parse_mode="HTML")


@router.callback_query(F.data == "menu:assistant")
async def callback_assistant(callback: CallbackQuery):
    """Обработчик кнопки Ассистент"""
    await callback.answer()
    
    text = (
        "💬 <b>AI-Ассистент</b>\n\n"
        "Задай любой вопрос по уходу за волосами, укладке или стрижкам — "
        "и получи персональный совет от AI-стилиста.\n\n"
        "Открой Mini App и перейди в раздел «Ассистент»:"
    )
    
    keyboard = InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(
            text="💬 Открыть ассистента",
            web_app=WebAppInfo(url=f"{MINIAPP_URL_WITH_VERSION}&tab=assistant")
        )]
    ])
    
    await callback.message.answer(text, reply_markup=keyboard, parse_mode="HTML")


@router.callback_query(F.data == "menu:main")
async def callback_main_menu(callback: CallbackQuery):
    """Обработчик кнопки Назад — возврат в главное меню"""
    await callback.answer()
    
    user = callback.from_user
    welcome_text = (
        f"👋 Привет, {user.first_name or 'друг'}!\n\n"
        f"Я — <b>Sheriff AI</b>. Помогу подобрать стрижку:\n"
        f"1️⃣ Загрузи фото → 2️⃣ Выбери стиль → 3️⃣ Смотри результат\n\n"
        f"Жми кнопку ниже 👇"
    )
    
    await callback.message.edit_text(
        welcome_text,
        reply_markup=get_welcome_inline_keyboard(),
        parse_mode="HTML"
    )


@router.callback_query(F.data == "menu:support")
async def callback_support(callback: CallbackQuery):
    """Обработчик кнопки Поддержка"""
    await callback.answer()
    
    text = (
        "💬 <b>Поддержка</b>\n\n"
        "Техподдержка: @Kviwinx (общие вопросы), @rahmin44 (по работе бота)\n"
        "Время: 10:00–22:00"
    )
    
    # Кнопка "Назад" для возврата в главное меню
    keyboard = InlineKeyboardMarkup(inline_keyboard=[
        [InlineKeyboardButton(text="← Назад", callback_data="menu:main")]
    ])
    
    await callback.message.edit_text(text, reply_markup=keyboard, parse_mode="HTML")

