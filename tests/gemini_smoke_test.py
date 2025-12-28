"""
Smoke-тест для диагностики проблем с Gemini 3 Pro Image.
Проверяет предобработку изображений и минимальный запрос к API.

Использование:
    python tests/gemini_smoke_test.py

Требования:
    - Файл .env с GOOGLE_API_KEY
    - Опционально: папка data/sample_photos/ с тестовым изображением
      (если нет - будет создана заглушка)
"""
import os
import sys
import io
from pathlib import Path

# Добавляем корневую директорию в путь
sys.path.insert(0, str(Path(__file__).parent.parent))

from dotenv import load_dotenv
from PIL import Image
from google import genai
from google.genai import types

from services.ai_images import prepare_face_image_for_gemini, validate_input_image
from config import config

load_dotenv()


def create_sample_image() -> bytes:
    """
    Создаёт простое тестовое изображение, если нет sample-файла.
    """
    # Создаём простое изображение 800x800 RGB
    img = Image.new('RGB', (800, 800), color=(100, 150, 200))
    
    # Сохраняем в байты
    output = io.BytesIO()
    img.save(output, format='JPEG', quality=90)
    output.seek(0)
    return output.getvalue()


def load_sample_image() -> bytes:
    """
    Загружает sample-изображение из data/sample_photos/ или создаёт заглушку.
    """
    sample_dir = Path(__file__).parent.parent / "data" / "sample_photos"
    sample_dir.mkdir(parents=True, exist_ok=True)
    
    # Ищем первый JPEG/PNG файл в папке
    for ext in ['*.jpg', '*.jpeg', '*.png']:
        files = list(sample_dir.glob(ext))
        if files:
            print(f"Используем sample-файл: {files[0]}")
            return files[0].read_bytes()
    
    # Если нет файлов - создаём заглушку
    print("⚠️  Sample-файл не найден, создаём тестовое изображение")
    print("   TODO: Добавьте реальное фото в data/sample_photos/ для более точного теста")
    return create_sample_image()


def main():
    print("=" * 60)
    print("Gemini 3 Pro Image Smoke Test")
    print("=" * 60)
    
    # Проверка API ключа
    if not config.GOOGLE_API_KEY:
        print("❌ ОШИБКА: GOOGLE_API_KEY не задан в .env")
        return 1
    
    print(f"✓ API ключ найден (префикс: {config.GOOGLE_API_KEY[:8]}...)")
    print(f"✓ Модель: {config.IMAGES_MODEL}")
    
    # Загружаем sample-изображение
    print("\n1. Загрузка sample-изображения...")
    try:
        raw_bytes = load_sample_image()
        print(f"   Размер файла: {len(raw_bytes)} байт")
        
        # Валидация входного изображения
        img = validate_input_image(raw_bytes)
        print(f"   ✓ Валидация пройдена: {img.size[0]}x{img.size[1]}")
    except Exception as e:
        print(f"   ❌ Ошибка валидации: {e}")
        return 1
    
    # Предобработка
    print("\n2. Предобработка изображения...")
    try:
        prepared_bytes = prepare_face_image_for_gemini(raw_bytes)
        prepared_img = Image.open(io.BytesIO(prepared_bytes))
        print(f"   ✓ Предобработка успешна")
        print(f"   Размер до: {img.size[0]}x{img.size[1]}")
        print(f"   Размер после: {prepared_img.size[0]}x{prepared_img.size[1]}")
        print(f"   Размер файла после: {len(prepared_bytes)} байт")
    except Exception as e:
        print(f"   ❌ Ошибка предобработки: {e}")
        return 1
    
    # Минимальный запрос к Gemini
    print("\n3. Отправка запроса к Gemini 3 Pro Image...")
    try:
        client = genai.Client(api_key=config.GOOGLE_API_KEY)
        
        # Простейший промпт для теста
        simple_prompt = "Apply a short, neat haircut to this person's photo. Keep the face identical."
        
        contents = [
            types.Content(
                role="user",
                parts=[
                    types.Part.from_bytes(
                        data=prepared_bytes,
                        mime_type="image/jpeg",
                    ),
                    types.Part.from_text(text=simple_prompt),
                ],
            )
        ]
        
        config_obj = types.GenerateContentConfig(
            response_modalities=["IMAGE"],
            temperature=0.35,
        )
        
        print(f"   Промпт: {simple_prompt[:50]}...")
        print(f"   Размер изображения: {prepared_img.size[0]}x{prepared_img.size[1]}")
        print(f"   MIME-тип: image/jpeg")
        print("   Отправка запроса...")
        
        resp = client.models.generate_content(
            model=config.IMAGES_MODEL,
            contents=contents,
            config=config_obj,
        )
        
        # Проверяем ответ
        img_result = None
        candidates = getattr(resp, "candidates", None)
        if candidates:
            for cand in candidates:
                content = getattr(cand, "content", None)
                if content:
                    parts = getattr(content, "parts", None) or []
                    for part in parts:
                        inline = getattr(part, "inline_data", None)
                        if inline and getattr(inline, "data", None):
                            img_result = inline.data
                            break
                if img_result:
                    break
        
        if img_result:
            result_img = Image.open(io.BytesIO(img_result))
            print(f"   ✓ Успешно получено изображение: {result_img.size[0]}x{result_img.size[1]}, {len(img_result)} байт")
            print("\n✅ ТЕСТ ПРОЙДЕН: Gemini 3 Pro Image отвечает корректно")
            return 0
        else:
            print("   ❌ Gemini вернул ответ без изображения")
            print(f"   Ответ: {resp}")
            return 1
            
    except Exception as e:
        print(f"   ❌ Ошибка запроса к Gemini: {type(e).__name__}: {e}")
        print(f"   Детали: {repr(e)}")
        
        # Пытаемся извлечь больше информации
        if hasattr(e, 'response'):
            if hasattr(e.response, 'text'):
                print(f"   Response text: {e.response.text[:500]}")
            if hasattr(e.response, 'status_code'):
                print(f"   Status code: {e.response.status_code}")
        
        return 1


if __name__ == "__main__":
    exit_code = main()
    sys.exit(exit_code)

