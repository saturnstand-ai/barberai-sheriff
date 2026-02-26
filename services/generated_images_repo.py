"""
Репозиторий для хранения сгенерированных изображений
Использует SQLite для метаданных и файловую систему для изображений
"""

import os
import uuid
import logging
import sqlite3
from datetime import datetime
from typing import Optional, List, Dict, Any
from pathlib import Path

logger = logging.getLogger(__name__)

# Директория для хранения сгенерированных изображений
GENERATED_IMAGES_DIR = Path(os.getenv("GENERATED_IMAGES_DIR", "data/generated"))
DB_PATH = Path(os.getenv("GENERATED_IMAGES_DB", "db/generated_images.db"))


class GeneratedImagesRepo:
    """
    Репозиторий для сохранения и получения сгенерированных изображений.
    """
    
    def __init__(self):
        # Создаём директории если не существуют
        GENERATED_IMAGES_DIR.mkdir(parents=True, exist_ok=True)
        DB_PATH.parent.mkdir(parents=True, exist_ok=True)
        
        self._init_db()
        logger.info(f"GeneratedImagesRepo initialized: images_dir={GENERATED_IMAGES_DIR}, db={DB_PATH}")
    
    def _init_db(self):
        """Инициализация таблицы в SQLite"""
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS generated_images (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    telegram_chat_id TEXT,
                    style_id TEXT,
                    style_title TEXT,
                    mode TEXT,
                    image_path TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    sent_to_telegram INTEGER DEFAULT 0
                )
            """)
            # Backward-compatible migration: add telegram_chat_id column if DB already exists
            try:
                conn.execute("ALTER TABLE generated_images ADD COLUMN telegram_chat_id TEXT")
            except sqlite3.OperationalError:
                # Column already exists
                pass
            conn.execute("CREATE INDEX IF NOT EXISTS idx_user_id ON generated_images(user_id)")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_created_at ON generated_images(created_at)")
            conn.commit()
    
    def save_image(
        self,
        user_id: str,
        image_bytes: bytes,
        style_id: Optional[str] = None,
        style_title: Optional[str] = None,
        mode: Optional[str] = None,
        telegram_chat_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Сохраняет сгенерированное изображение.
        
        Args:
            user_id: ID пользователя Telegram
            image_bytes: Байты изображения
            style_id: ID стиля из каталога
            style_title: Название стиля
            mode: Режим генерации (preset/custom/reference)
        
        Returns:
            Dict с id, image_url и другими метаданными
        """
        image_id = str(uuid.uuid4())
        timestamp = datetime.utcnow().isoformat()
        
        # Сохраняем файл
        filename = f"{image_id}.jpg"
        file_path = GENERATED_IMAGES_DIR / filename
        
        with open(file_path, "wb") as f:
            f.write(image_bytes)
        
        # Сохраняем метаданные в БД
        with sqlite3.connect(DB_PATH) as conn:
            conn.execute("""
                INSERT INTO generated_images 
                (id, user_id, telegram_chat_id, style_id, style_title, mode, image_path, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """, (image_id, user_id, telegram_chat_id, style_id, style_title, mode, str(file_path), timestamp))
            conn.commit()
        
        logger.info(f"Saved generated image: id={image_id}, user={user_id}, style={style_id}")
        
        return {
            "id": image_id,
            "user_id": user_id,
            "telegram_chat_id": telegram_chat_id,
            "style_id": style_id,
            "style_title": style_title,
            "mode": mode,
            "image_path": str(file_path),
            "image_url": f"/api/generated/{image_id}",
            "created_at": timestamp,
        }
    
    def get_image(self, image_id: str) -> Optional[bytes]:
        """Получает байты изображения по ID"""
        with sqlite3.connect(DB_PATH) as conn:
            cursor = conn.execute(
                "SELECT image_path FROM generated_images WHERE id = ?",
                (image_id,)
            )
            row = cursor.fetchone()
            
            if not row:
                return None
            
            image_path = Path(row[0])
            if not image_path.exists():
                logger.warning(f"Image file not found: {image_path}")
                return None
            
            with open(image_path, "rb") as f:
                return f.read()
    
    def get_image_metadata(self, image_id: str) -> Optional[Dict[str, Any]]:
        """Получает метаданные изображения по ID"""
        with sqlite3.connect(DB_PATH) as conn:
            conn.row_factory = sqlite3.Row
            cursor = conn.execute(
                "SELECT * FROM generated_images WHERE id = ?",
                (image_id,)
            )
            row = cursor.fetchone()
            
            if not row:
                return None
            
            return dict(row)
    
    def get_user_history(self, user_id: str, limit: int = 20) -> List[Dict[str, Any]]:
        """
        Получает историю сгенерированных изображений пользователя.
        
        Args:
            user_id: ID пользователя Telegram
            limit: Максимальное количество записей
        
        Returns:
            Список метаданных изображений (от новых к старым)
        """
        with sqlite3.connect(DB_PATH) as conn:
            conn.row_factory = sqlite3.Row
            cursor = conn.execute("""
                SELECT id, user_id, style_id, style_title, mode, created_at, sent_to_telegram
                FROM generated_images 
                WHERE user_id = ?
                ORDER BY created_at DESC
                LIMIT ?
            """, (user_id, limit))
            
            rows = cursor.fetchall()
            result = []
            for row in rows:
                item = dict(row)
                item["image_url"] = f"/api/generated/{item['id']}"
                result.append(item)
            
            return result
    
    def mark_sent_to_telegram(self, image_id: str) -> bool:
        """Отмечает изображение как отправленное в Telegram"""
        with sqlite3.connect(DB_PATH) as conn:
            cursor = conn.execute(
                "UPDATE generated_images SET sent_to_telegram = 1 WHERE id = ?",
                (image_id,)
            )
            conn.commit()
            return cursor.rowcount > 0


# Глобальный экземпляр
generated_images_repo = GeneratedImagesRepo()
