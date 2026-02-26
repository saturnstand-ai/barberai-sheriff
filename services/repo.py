"""
Репозитории для работы с SQLite через aiosqlite
"""
import logging
import json
from typing import Optional, List, Dict, Any
import aiosqlite

from config import config
from services.utils import get_current_datetime

logger = logging.getLogger(__name__)


class Database:
    """Класс для работы с базой данных"""
    
    def __init__(self, db_path: str = config.DB_PATH):
        self.db_path = db_path
    
    async def init_db(self) -> None:
        """Инициализация базы данных и создание таблиц"""
        async with aiosqlite.connect(self.db_path) as db:
            # Enable WAL mode for better concurrency
            await db.execute("PRAGMA journal_mode=WAL;")
            await db.execute("PRAGMA busy_timeout=5000;")
            
            # Таблица пользователей
            await db.execute("""
                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    tg_id INTEGER UNIQUE NOT NULL,
                    first_name TEXT,
                    username TEXT,
                    cashback INTEGER DEFAULT 0,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            """)
            
            # Таблица записей
            await db.execute("""
                CREATE TABLE IF NOT EXISTS bookings (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    full_name TEXT NOT NULL,
                    phone TEXT NOT NULL,
                    dt_utc TEXT NOT NULL,
                    comment TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (user_id) REFERENCES users(id)
                )
            """)
            
            # Таблица заказов
            await db.execute("""
                CREATE TABLE IF NOT EXISTS orders (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    items_json TEXT NOT NULL,
                    total INTEGER NOT NULL,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (user_id) REFERENCES users(id)
                )
            """)
            
            await db.commit()
            logger.info("База данных инициализирована")
    
    # --- Работа с пользователями ---
    
    async def get_or_create_user(
        self, 
        tg_id: int, 
        first_name: Optional[str] = None,
        username: Optional[str] = None
    ) -> int:
        """Получить или создать пользователя, вернуть внутренний ID"""
        async with aiosqlite.connect(self.db_path) as db:
            # Проверяем существование
            cursor = await db.execute(
                "SELECT id FROM users WHERE tg_id = ?",
                (tg_id,)
            )
            row = await cursor.fetchone()
            
            if row:
                return row[0]
            
            # Создаём нового
            cursor = await db.execute(
                """
                INSERT INTO users (tg_id, first_name, username, cashback)
                VALUES (?, ?, ?, 0)
                """,
                (tg_id, first_name, username)
            )
            await db.commit()
            return cursor.lastrowid
    
    async def get_user_by_tg_id(self, tg_id: int) -> Optional[Dict[str, Any]]:
        """Получить пользователя по Telegram ID"""
        async with aiosqlite.connect(self.db_path) as db:
            db.row_factory = aiosqlite.Row
            cursor = await db.execute(
                "SELECT * FROM users WHERE tg_id = ?",
                (tg_id,)
            )
            row = await cursor.fetchone()
            if row:
                return dict(row)
            return None
    
    async def update_cashback(self, tg_id: int, amount: int) -> None:
        """Добавить кэшбэк пользователю"""
        async with aiosqlite.connect(self.db_path) as db:
            await db.execute(
                "UPDATE users SET cashback = cashback + ? WHERE tg_id = ?",
                (amount, tg_id)
            )
            await db.commit()
    
    async def get_cashback(self, tg_id: int) -> int:
        """Получить баланс кэшбэка пользователя"""
        user = await self.get_user_by_tg_id(tg_id)
        if user:
            return user.get('cashback', 0)
        return 0
    
    # --- Работа с записями ---
    
    async def create_booking(
        self,
        user_id: int,
        full_name: str,
        phone: str,
        dt_utc: str,
        comment: Optional[str] = None
    ) -> int:
        """Создать запись на стрижку"""
        async with aiosqlite.connect(self.db_path) as db:
            cursor = await db.execute(
                """
                INSERT INTO bookings (user_id, full_name, phone, dt_utc, comment, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (user_id, full_name, phone, dt_utc, comment, get_current_datetime())
            )
            await db.commit()
            logger.info(f"Создана запись #{cursor.lastrowid} для пользователя {user_id}")
            return cursor.lastrowid
    
    async def get_user_bookings(self, user_id: int) -> List[Dict[str, Any]]:
        """Получить все записи пользователя"""
        async with aiosqlite.connect(self.db_path) as db:
            db.row_factory = aiosqlite.Row
            cursor = await db.execute(
                "SELECT * FROM bookings WHERE user_id = ? ORDER BY created_at DESC",
                (user_id,)
            )
            rows = await cursor.fetchall()
            return [dict(row) for row in rows]
    
    # --- Работа с заказами ---
    
    async def create_order(
        self,
        user_id: int,
        items: List[Dict[str, Any]],
        total: int
    ) -> int:
        """Создать заказ в магазине"""
        async with aiosqlite.connect(self.db_path) as db:
            items_json = json.dumps(items, ensure_ascii=False)
            cursor = await db.execute(
                """
                INSERT INTO orders (user_id, items_json, total, created_at)
                VALUES (?, ?, ?, ?)
                """,
                (user_id, items_json, total, get_current_datetime())
            )
            await db.commit()
            logger.info(f"Создан заказ #{cursor.lastrowid} на сумму {total} руб.")
            return cursor.lastrowid
    
    async def get_user_orders(self, user_id: int) -> List[Dict[str, Any]]:
        """Получить все заказы пользователя"""
        async with aiosqlite.connect(self.db_path) as db:
            db.row_factory = aiosqlite.Row
            cursor = await db.execute(
                "SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC",
                (user_id,)
            )
            rows = await cursor.fetchall()
            result = []
            for row in rows:
                order_dict = dict(row)
                # Парсим JSON с товарами
                order_dict['items'] = json.loads(order_dict['items_json'])
                result.append(order_dict)
            return result


# Глобальный экземпляр базы данных
db = Database()

