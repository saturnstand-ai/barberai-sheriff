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
    """Inline-кнопка для открытия Mini App"""
    buttons = [
        [InlineKeyboardButton(
            text="✨ Открыть приложение",
            web_app=WebAppInfo(url=MINIAPP_URL_WITH_VERSION)
        )],
    ]
    return InlineKeyboardMarkup(inline_keyboard=buttons)


async def check_subscription(user_id: int, bot) -> bool:
    """Проверка подписки на канал @sheriffbarber"""
    CHANNEL_USERNAME = "@sheriffbarber"
    try:
        member = await bot.get_chat_member(chat_id=CHANNEL_USERNAME, user_id=user_id)
        return member.status in ["member", "administrator", "creator"]
    except Exception as e:
        logger.error(f"Ошибка проверки подписки для {user_id}: {e}")
        return False


def get_subscription_keyboard() -> InlineKeyboardMarkup:
    """Клавиатура для неподписанных пользователей"""
    buttons = [
        [InlineKeyboardButton(
            text="📢 Подписаться на канал",
            url="https://t.me/sheriffbarber"
        )],
        [InlineKeyboardButton(
            text="✅ Проверить подписку",
            callback_data="check_subscription"
        )]
    ]
    return InlineKeyboardMarkup(inline_keyboard=buttons)


@router.message(CommandStart())
async def cmd_start(message: Message, state: FSMContext):
    """Обработчик команды /start с проверкой подписки"""
    print("🔥🔥🔥 REAL START HANDLER ACTIVE 🔥🔥🔥")
    await state.clear()
    
    user = message.from_user
    await db.get_or_create_user(
        tg_id=user.id,
        first_name=user.first_name,
        username=user.username
    )
    
    # Проверяем подписку
    is_subscribed = await check_subscription(user.id, message.bot)
    
    if not is_subscribed:
        # Пользователь НЕ подписан
        text = (
            f"👋 Добро пожаловать в Sheriff AI\n\n"
            f"❗ Чтобы пользоваться Sheriff AI, подпишитесь на наш канал:\n"
            f"@sheriffbarber\n\n"
            f"После подписки нажмите «Проверить подписку» 👇"
        )
        await message.answer(
            text,
            reply_markup=get_subscription_keyboard(),
            parse_mode="HTML"
        )
        logger.info(f"Пользователь {user.id} не подписан на канал")
    else:
        # Пользователь подписан — показываем Mini App
        welcome_text = (
            f"👋 Добро пожаловать в Sheriff AI\n\n"
            f"Не угадывай со стрижкой.\n"
            f"Здесь ты можешь увидеть результат заранее, подобрать стиль под форму лица\n"
            f"и записаться к проверенному мастеру Sheriff Barbershop.\n\n"
            f"Нажми кнопку ниже и попробуй 👇"
        )
        await message.answer(
            welcome_text,
            reply_markup=get_welcome_inline_keyboard(),
            parse_mode="HTML"
        )
        logger.info(f"Пользователь {user.id} ({user.username}) запустил бота")


@router.callback_query(F.data == "check_subscription")
async def callback_check_subscription(callback: CallbackQuery):
    """Обработчик кнопки 'Проверить подписку'"""
    await callback.answer()
    
    user_id = callback.from_user.id
    is_subscribed = await check_subscription(user_id, callback.bot)
    
    if is_subscribed:
        # Подписка подтверждена — показываем Mini App
        text = (
            f"👋 Добро пожаловать в Sheriff AI\n\n"
            f"Не угадывай со стрижкой.\n"
            f"Здесь ты можешь увидеть результат заранее, подобрать стиль под форму лица\n"
            f"и записаться к проверенному мастеру Sheriff Barbershop.\n\n"
            f"Нажми кнопку ниже и попробуй 👇"
        )
        await callback.message.edit_text(
            text,
            reply_markup=get_welcome_inline_keyboard(),
            parse_mode="HTML"
        )
        logger.info(f"Пользователь {user_id} подтвердил подписку")
    else:
        # Всё ещё не подписан
        text = (
            f"❌ Вы ещё не подписались на канал.\n\n"
            f"Подпишитесь на @sheriffbarber и нажмите «Проверить подписку» снова 👇"
        )
        await callback.message.edit_text(
            text,
            reply_markup=get_subscription_keyboard(),
            parse_mode="HTML"
        )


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
    # Проверяем подписку
    is_subscribed = await check_subscription(message.from_user.id, message.bot)
    if not is_subscribed:
        await message.answer(
            "❗ Для доступа к этой функции подпишитесь на канал @sheriffbarber",
            reply_markup=get_subscription_keyboard(),
            parse_mode="HTML"
        )
        logger.info(f"Пользователь {message.from_user.id} попытался открыть квиз без подписки")
        return
    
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
    
    # Проверяем подписку
    is_subscribed = await check_subscription(callback.from_user.id, callback.bot)
    if not is_subscribed:
        await callback.message.answer(
            "❗ Для доступа к этой функции подпишитесь на канал @sheriffbarber",
            reply_markup=get_subscription_keyboard(),
            parse_mode="HTML"
        )
        logger.info(f"Пользователь {callback.from_user.id} попытался открыть ассистента без подписки")
        return
    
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
        f"👋 Добро пожаловать в Sheriff AI\n\n"
        f"Не угадывай со стрижкой.\n"
        f"Здесь ты можешь увидеть результат заранее, подобрать стиль под форму лица\n"
        f"и записаться к проверенному мастеру Sheriff Barbershop.\n\n"
        f"Нажми кнопку ниже и попробуй 👇"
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

