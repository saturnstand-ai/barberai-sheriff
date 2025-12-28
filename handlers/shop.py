"""
Обработчик магазина средств ухода
"""
import logging
from typing import Dict, List
from aiogram import Router, F
from aiogram.exceptions import TelegramBadRequest
from aiogram.types import Message, CallbackQuery, InlineKeyboardMarkup, InlineKeyboardButton
from aiogram.fsm.context import FSMContext

from config import config
from services.repo import db

logger = logging.getLogger(__name__)

router = Router(name='shop')


async def safe_edit_text(callback: CallbackQuery, text: str, **kwargs):
    """Безопасное редактирование текста сообщения с обработкой ошибок"""
    try:
        await callback.message.edit_text(text, **kwargs)
    except TelegramBadRequest as e:
        logger.warning(f"Не удалось отредактировать сообщение: {e}")
        # Если не получилось отредактировать, отправляем новое сообщение
        try:
            await callback.message.answer(text, **kwargs)
        except Exception as e2:
            logger.error(f"Не удалось отправить новое сообщение: {e2}")


# Каталог товаров
PRODUCTS = {
    "powder": {
        "id": "powder",
        "name": "Пудра для укладки",
        "price": 690,
        "emoji": "💨"
    },
    "clay": {
        "id": "clay",
        "name": "Глина для волос",
        "price": 790,
        "emoji": "🏺"
    },
    "wax": {
        "id": "wax",
        "name": "Воск для укладки",
        "price": 750,
        "emoji": "🕯"
    }
}

CASHBACK_PERCENT = 5


def get_shop_keyboard() -> InlineKeyboardMarkup:
    """Клавиатура каталога магазина"""
    buttons = []
    
    for product in PRODUCTS.values():
        buttons.append([
            InlineKeyboardButton(
                text=f"{product['emoji']} {product['name']} — {product['price']} ₽",
                callback_data=f"shop:view:{product['id']}"
            )
        ])
    
    buttons.append([
        InlineKeyboardButton(
            text="🛒 Корзина",
            callback_data="shop:cart"
        )
    ])
    
    return InlineKeyboardMarkup(inline_keyboard=buttons)


def get_product_keyboard(product_id: str, in_cart: bool = False) -> InlineKeyboardMarkup:
    """Клавиатура товара"""
    buttons = []
    
    if not in_cart:
        buttons.append([
            InlineKeyboardButton(
                text="➕ Добавить в корзину",
                callback_data=f"shop:add:{product_id}"
            )
        ])
    else:
        buttons.append([
            InlineKeyboardButton(
                text="✅ В корзине",
                callback_data=f"shop:noop"
            )
        ])
        buttons.append([
            InlineKeyboardButton(
                text="➖ Убрать из корзины",
                callback_data=f"shop:remove:{product_id}"
            )
        ])
    
    buttons.append([
        InlineKeyboardButton(
            text="⬅️ Назад в каталог",
            callback_data="shop:catalog"
        )
    ])
    
    return InlineKeyboardMarkup(inline_keyboard=buttons)


def get_cart_keyboard(has_items: bool = False) -> InlineKeyboardMarkup:
    """Клавиатура корзины"""
    buttons = []
    
    if has_items:
        buttons.append([
            InlineKeyboardButton(
                text="✅ Оформить заказ",
                callback_data="shop:checkout"
            )
        ])
        buttons.append([
            InlineKeyboardButton(
                text="🗑 Очистить корзину",
                callback_data="shop:clear"
            )
        ])
    
    buttons.append([
        InlineKeyboardButton(
            text="⬅️ Вернуться в каталог",
            callback_data="shop:catalog"
        )
    ])
    
    return InlineKeyboardMarkup(inline_keyboard=buttons)


def format_cart_text(cart: Dict[str, int]) -> str:
    """Форматирование текста корзины"""
    if not cart:
        return (
            "🛒 <b>Корзина пуста</b>\n\n"
            "Добавьте товары из каталога!"
        )
    
    text = "🛒 <b>Ваша корзина:</b>\n\n"
    total = 0
    
    for product_id, quantity in cart.items():
        product = PRODUCTS.get(product_id)
        if product:
            item_total = product['price'] * quantity
            total += item_total
            text += (
                f"{product['emoji']} <b>{product['name']}</b>\n"
                f"   {quantity} шт. × {product['price']} ₽ = {item_total} ₽\n\n"
            )
    
    cashback_amount = int(total * CASHBACK_PERCENT / 100)
    
    text += (
        f"💰 <b>Итого: {total} ₽</b>\n"
        f"🎁 Кэшбэк: +{cashback_amount} баллов ({CASHBACK_PERCENT}%)"
    )
    
    return text


@router.message(F.text == "🛍 Магазин ухода")
async def show_shop(message: Message, state: FSMContext):
    """Показать каталог магазина"""
    await state.clear()
    
    text = (
        "🛍 <b>Магазин средств ухода</b>\n\n"
        "Профессиональные средства для укладки волос!\n"
        "За каждый заказ получай 5% кэшбэка.\n\n"
        "Выбери товар из каталога:"
    )
    
    await message.answer(
        text,
        reply_markup=get_shop_keyboard(),
        parse_mode="HTML"
    )


@router.callback_query(F.data == "shop:catalog")
async def show_catalog(callback: CallbackQuery):
    """Показать каталог"""
    await callback.answer()
    
    text = (
        "🛍 <b>Магазин средств ухода</b>\n\n"
        "Профессиональные средства для укладки волос!\n"
        "За каждый заказ получай 5% кэшбэка.\n\n"
        "Выбери товар из каталога:"
    )
    
    await safe_edit_text(
        callback,
        text,
        reply_markup=get_shop_keyboard(),
        parse_mode="HTML"
    )


@router.callback_query(F.data.startswith("shop:view:"))
async def view_product(callback: CallbackQuery, state: FSMContext):
    """Просмотр товара"""
    await callback.answer()
    
    product_id = callback.data.split(":", 2)[2]
    product = PRODUCTS.get(product_id)
    
    if not product:
        await callback.answer("❌ Товар не найден", show_alert=True)
        return
    
    # Проверяем корзину
    data = await state.get_data()
    cart = data.get('cart', {})
    in_cart = product_id in cart
    
    text = (
        f"{product['emoji']} <b>{product['name']}</b>\n\n"
        f"💰 Цена: <b>{product['price']} ₽</b>\n\n"
        f"Профессиональное средство для укладки.\n"
        f"Подходит для всех типов волос."
    )
    
    await safe_edit_text(
        callback,
        text,
        reply_markup=get_product_keyboard(product_id, in_cart),
        parse_mode="HTML"
    )


@router.callback_query(F.data.startswith("shop:add:"))
async def add_to_cart(callback: CallbackQuery, state: FSMContext):
    """Добавить товар в корзину"""
    product_id = callback.data.split(":", 2)[2]
    product = PRODUCTS.get(product_id)
    
    if not product:
        await callback.answer("❌ Товар не найден", show_alert=True)
        return
    
    # Добавляем в корзину
    data = await state.get_data()
    cart = data.get('cart', {})
    cart[product_id] = cart.get(product_id, 0) + 1
    await state.update_data(cart=cart)
    
    await callback.answer(
        f"✅ {product['name']} добавлен в корзину!",
        show_alert=False
    )
    
    # Обновляем кнопки
    text = (
        f"{product['emoji']} <b>{product['name']}</b>\n\n"
        f"💰 Цена: <b>{product['price']} ₽</b>\n\n"
        f"Профессиональное средство для укладки.\n"
        f"Подходит для всех типов волос."
    )
    
    await safe_edit_text(
        callback,
        text,
        reply_markup=get_product_keyboard(product_id, in_cart=True),
        parse_mode="HTML"
    )


@router.callback_query(F.data.startswith("shop:remove:"))
async def remove_from_cart(callback: CallbackQuery, state: FSMContext):
    """Убрать товар из корзины"""
    product_id = callback.data.split(":", 2)[2]
    product = PRODUCTS.get(product_id)
    
    if not product:
        await callback.answer("❌ Товар не найден", show_alert=True)
        return
    
    # Убираем из корзины
    data = await state.get_data()
    cart = data.get('cart', {})
    
    if product_id in cart:
        cart[product_id] -= 1
        if cart[product_id] <= 0:
            del cart[product_id]
        await state.update_data(cart=cart)
    
    await callback.answer(
        f"🗑 {product['name']} убран из корзины",
        show_alert=False
    )
    
    # Обновляем кнопки
    text = (
        f"{product['emoji']} <b>{product['name']}</b>\n\n"
        f"💰 Цена: <b>{product['price']} ₽</b>\n\n"
        f"Профессиональное средство для укладки.\n"
        f"Подходит для всех типов волос."
    )
    
    await safe_edit_text(
        callback,
        text,
        reply_markup=get_product_keyboard(product_id, in_cart=False),
        parse_mode="HTML"
    )


@router.callback_query(F.data == "shop:cart")
async def show_cart(callback: CallbackQuery, state: FSMContext):
    """Показать корзину"""
    await callback.answer()
    
    data = await state.get_data()
    cart = data.get('cart', {})
    
    text = format_cart_text(cart)
    has_items = len(cart) > 0
    
    await safe_edit_text(
        callback,
        text,
        reply_markup=get_cart_keyboard(has_items),
        parse_mode="HTML"
    )


@router.callback_query(F.data == "shop:clear")
async def clear_cart(callback: CallbackQuery, state: FSMContext):
    """Очистить корзину"""
    await state.update_data(cart={})
    await callback.answer("🗑 Корзина очищена", show_alert=False)
    
    text = (
        "🛒 <b>Корзина пуста</b>\n\n"
        "Добавьте товары из каталога!"
    )
    
    await safe_edit_text(
        callback,
        text,
        reply_markup=get_cart_keyboard(has_items=False),
        parse_mode="HTML"
    )


@router.callback_query(F.data == "shop:checkout")
async def checkout(callback: CallbackQuery, state: FSMContext):
    """Оформление заказа"""
    await callback.answer()
    
    user = callback.from_user
    data = await state.get_data()
    cart = data.get('cart', {})
    
    if not cart:
        await callback.answer("❌ Корзина пуста", show_alert=True)
        return
    
    # Рассчитываем итоги
    items = []
    total = 0
    
    for product_id, quantity in cart.items():
        product = PRODUCTS.get(product_id)
        if product:
            item_total = product['price'] * quantity
            total += item_total
            items.append({
                "id": product_id,
                "name": product['name'],
                "price": product['price'],
                "quantity": quantity,
                "total": item_total
            })
    
    # Получаем пользователя
    user_id = await db.get_or_create_user(
        tg_id=user.id,
        first_name=user.first_name,
        username=user.username
    )
    
    # Создаём заказ
    order_id = await db.create_order(
        user_id=user_id,
        items=items,
        total=total
    )
    
    # Начисляем кэшбэк
    cashback_amount = int(total * CASHBACK_PERCENT / 100)
    await db.update_cashback(user.id, cashback_amount)
    
    # Очищаем корзину
    await state.update_data(cart={})
    
    # Подтверждение
    order_text = (
        "✅ <b>Заказ оформлен!</b>\n\n"
        f"📋 Номер заказа: <code>#{order_id}</code>\n\n"
        "📦 <b>Состав заказа:</b>\n"
    )
    
    for item in items:
        order_text += (
            f"• {item['name']}: {item['quantity']} шт. × "
            f"{item['price']} ₽ = {item['total']} ₽\n"
        )
    
    order_text += (
        f"\n💰 <b>Итого: {total} ₽</b>\n"
        f"🎁 Начислено кэшбэка: <b>+{cashback_amount} баллов</b>\n\n"
        "Спасибо за заказ! Мы свяжемся с вами для уточнения деталей доставки."
    )
    
    await safe_edit_text(
        callback,
        order_text,
        reply_markup=get_cart_keyboard(has_items=False),
        parse_mode="HTML"
    )
    
    # Уведомление админу
    if config.ADMIN_ID:
        admin_text = (
            "🛍 <b>Новый заказ в магазине!</b>\n\n"
            f"📋 ID заказа: <code>#{order_id}</code>\n"
            f"👤 Пользователь: @{user.username or 'нет username'} "
            f"(ID: <code>{user.id}</code>)\n\n"
            "📦 <b>Состав:</b>\n"
        )
        
        for item in items:
            admin_text += f"• {item['name']}: {item['quantity']} шт.\n"
        
        admin_text += f"\n💰 <b>Сумма: {total} ₽</b>"
        
        try:
            await callback.bot.send_message(
                chat_id=config.ADMIN_ID,
                text=admin_text,
                parse_mode="HTML"
            )
        except Exception as e:
            logger.error(f"Не удалось отправить уведомление админу: {e}")
    
    logger.info(f"Создан заказ #{order_id} от пользователя {user.id} на сумму {total} руб.")


@router.callback_query(F.data == "shop:noop")
async def noop_callback(callback: CallbackQuery):
    """Заглушка для неактивных кнопок"""
    await callback.answer()

