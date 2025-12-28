"""
Обработчик онлайн-записи на стрижку
"""
import logging
from aiogram import Router, F
from aiogram.types import Message, ReplyKeyboardMarkup, KeyboardButton, ReplyKeyboardRemove
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup

from config import config
from services.repo import db
from services.utils import validate_phone, format_phone

logger = logging.getLogger(__name__)

router = Router(name='booking')


class BookingStates(StatesGroup):
    """Состояния FSM для записи"""
    waiting_full_name = State()
    waiting_phone = State()
    waiting_datetime = State()
    waiting_comment = State()


def get_cancel_keyboard() -> ReplyKeyboardMarkup:
    """Клавиатура с кнопкой отмены"""
    keyboard = [[KeyboardButton(text="❌ Отменить запись")]]
    return ReplyKeyboardMarkup(
        keyboard=keyboard,
        resize_keyboard=True,
        one_time_keyboard=True
    )


def get_skip_keyboard() -> ReplyKeyboardMarkup:
    """Клавиатура с кнопками пропуска и отмены"""
    keyboard = [
        [KeyboardButton(text="⏭ Пропустить")],
        [KeyboardButton(text="❌ Отменить запись")]
    ]
    return ReplyKeyboardMarkup(
        keyboard=keyboard,
        resize_keyboard=True,
        one_time_keyboard=True
    )


@router.message(F.text == "🗓 Записаться онлайн")
async def start_booking(message: Message, state: FSMContext):
    """Начало процесса записи"""
    await state.clear()
    
    text = (
        "📝 <b>Онлайн-запись на стрижку</b>\n\n"
        "Заполни несколько полей, и мы забронируем для тебя удобное время!\n\n"
        "Шаг 1 из 4: <b>Как тебя зовут?</b>\n"
        "Укажи полное имя (Имя Фамилия)"
    )
    
    await message.answer(
        text,
        reply_markup=get_cancel_keyboard(),
        parse_mode="HTML"
    )
    await state.set_state(BookingStates.waiting_full_name)


@router.message(BookingStates.waiting_full_name, F.text == "❌ Отменить запись")
@router.message(BookingStates.waiting_phone, F.text == "❌ Отменить запись")
@router.message(BookingStates.waiting_datetime, F.text == "❌ Отменить запись")
@router.message(BookingStates.waiting_comment, F.text == "❌ Отменить запись")
async def cancel_booking(message: Message, state: FSMContext):
    """Отмена записи"""
    await state.clear()
    
    from handlers.start import get_main_menu_keyboard
    
    await message.answer(
        "❌ Запись отменена",
        reply_markup=get_main_menu_keyboard()
    )


@router.message(BookingStates.waiting_full_name)
async def process_full_name(message: Message, state: FSMContext):
    """Обработка ФИО"""
    full_name = message.text.strip()
    
    if len(full_name) < 2:
        await message.answer(
            "❌ Имя слишком короткое. Пожалуйста, укажи полное имя:"
        )
        return
    
    await state.update_data(full_name=full_name)
    
    text = (
        f"✅ Имя: <b>{full_name}</b>\n\n"
        f"Шаг 2 из 4: <b>Номер телефона</b>\n"
        f"Укажи свой номер телефона для связи\n"
        f"Например: +7 900 123-45-67"
    )
    
    await message.answer(text, parse_mode="HTML")
    await state.set_state(BookingStates.waiting_phone)


@router.message(BookingStates.waiting_phone)
async def process_phone(message: Message, state: FSMContext):
    """Обработка номера телефона"""
    phone = message.text.strip()
    
    if not validate_phone(phone):
        await message.answer(
            "❌ Некорректный номер телефона.\n"
            "Пожалуйста, укажи номер в формате: +7 900 123-45-67"
        )
        return
    
    formatted_phone = format_phone(phone)
    await state.update_data(phone=formatted_phone)
    
    text = (
        f"✅ Телефон: <b>{formatted_phone}</b>\n\n"
        f"Шаг 3 из 4: <b>Дата и время</b>\n"
        f"Укажи желаемую дату и время визита\n"
        f"Например: 20 ноября, 14:00"
    )
    
    await message.answer(text, parse_mode="HTML")
    await state.set_state(BookingStates.waiting_datetime)


@router.message(BookingStates.waiting_datetime)
async def process_datetime(message: Message, state: FSMContext):
    """Обработка даты и времени"""
    dt_text = message.text.strip()
    
    if len(dt_text) < 5:
        await message.answer(
            "❌ Укажи дату и время.\n"
            "Например: 20 ноября, 14:00"
        )
        return
    
    await state.update_data(dt_utc=dt_text)
    
    text = (
        f"✅ Дата и время: <b>{dt_text}</b>\n\n"
        f"Шаг 4 из 4: <b>Комментарий</b> (необязательно)\n"
        f"Можешь добавить пожелания или комментарий к записи,\n"
        f"либо нажми \"Пропустить\""
    )
    
    await message.answer(
        text,
        reply_markup=get_skip_keyboard(),
        parse_mode="HTML"
    )
    await state.set_state(BookingStates.waiting_comment)


@router.message(BookingStates.waiting_comment, F.text == "⏭ Пропустить")
async def skip_comment(message: Message, state: FSMContext):
    """Пропуск комментария"""
    await finalize_booking(message, state, comment=None)


@router.message(BookingStates.waiting_comment)
async def process_comment(message: Message, state: FSMContext):
    """Обработка комментария"""
    comment = message.text.strip()
    await finalize_booking(message, state, comment=comment)


async def finalize_booking(message: Message, state: FSMContext, comment: str = None):
    """Финализация записи"""
    data = await state.get_data()
    user = message.from_user
    
    # Получаем внутренний ID пользователя
    user_id = await db.get_or_create_user(
        tg_id=user.id,
        first_name=user.first_name,
        username=user.username
    )
    
    # Создаём запись
    booking_id = await db.create_booking(
        user_id=user_id,
        full_name=data['full_name'],
        phone=data['phone'],
        dt_utc=data['dt_utc'],
        comment=comment
    )
    
    # Подтверждение пользователю
    from handlers.start import get_main_menu_keyboard
    
    confirmation_text = (
        "✅ <b>Запись успешно создана!</b>\n\n"
        f"📋 Номер записи: <code>#{booking_id}</code>\n"
        f"👤 Имя: {data['full_name']}\n"
        f"📞 Телефон: {data['phone']}\n"
        f"📅 Дата и время: {data['dt_utc']}\n"
    )
    
    if comment:
        confirmation_text += f"💬 Комментарий: {comment}\n"
    
    confirmation_text += (
        "\nМы свяжемся с тобой для подтверждения!\n"
        "До встречи! ✂️"
    )
    
    await message.answer(
        confirmation_text,
        reply_markup=get_main_menu_keyboard(),
        parse_mode="HTML"
    )
    
    # Уведомление админу
    if config.ADMIN_ID:
        admin_text = (
            "🔔 <b>Новая запись!</b>\n\n"
            f"📋 ID: <code>#{booking_id}</code>\n"
            f"👤 Имя: {data['full_name']}\n"
            f"📞 Телефон: {data['phone']}\n"
            f"📅 Дата/время: {data['dt_utc']}\n"
        )
        
        if comment:
            admin_text += f"💬 Комментарий: {comment}\n"
        
        admin_text += (
            f"\n👨‍💼 Пользователь: @{user.username or 'нет username'} "
            f"(ID: <code>{user.id}</code>)"
        )
        
        try:
            await message.bot.send_message(
                chat_id=config.ADMIN_ID,
                text=admin_text,
                parse_mode="HTML"
            )
        except Exception as e:
            logger.error(f"Не удалось отправить уведомление админу: {e}")
    
    await state.clear()
    logger.info(f"Создана запись #{booking_id} от пользователя {user.id}")

