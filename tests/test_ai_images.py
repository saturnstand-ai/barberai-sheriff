"""
Юнит-тесты для services/ai_images.py
"""
import pytest
import base64
from io import BytesIO
from PIL import Image
from unittest.mock import AsyncMock, patch, MagicMock

import sys
import os

# Добавляем родительскую директорию в путь для импорта
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from services.ai_images import AIImagesService, AIImagesError


@pytest.fixture
def ai_service():
    """Фикстура сервиса"""
    return AIImagesService()


@pytest.fixture
def sample_image_bytes():
    """Генерация тестового изображения"""
    img = Image.new('RGB', (100, 100), color='red')
    output = BytesIO()
    img.save(output, format='JPEG')
    return output.getvalue()


def test_encode_decode_image(ai_service, sample_image_bytes):
    """Тест кодирования и декодирования изображения"""
    # Кодируем
    encoded = ai_service._encode_image(sample_image_bytes)
    assert isinstance(encoded, str)
    assert len(encoded) > 0
    
    # Декодируем обратно
    decoded = ai_service._decode_image(encoded)
    assert decoded == sample_image_bytes


def test_is_mock_mode(ai_service):
    """Тест определения mock режима"""
    # Без API ключа должен быть mock режим
    original_key = ai_service.api_key
    
    ai_service.api_key = ""
    assert ai_service._is_mock_mode() is True
    
    ai_service.api_key = "test_key"
    assert ai_service._is_mock_mode() is False
    
    ai_service.api_key = original_key


def test_validate_image_success(ai_service, sample_image_bytes):
    """Тест успешной валидации изображения"""
    assert ai_service._validate_image(sample_image_bytes) is True


def test_validate_image_too_large(ai_service):
    """Тест валидации слишком большого изображения"""
    # Создаём "большое" изображение
    large_bytes = b'x' * (9 * 1024 * 1024)  # 9 МБ
    
    with pytest.raises(AIImagesError, match="слишком большое"):
        ai_service._validate_image(large_bytes)


def test_validate_image_invalid_format(ai_service):
    """Тест валидации неверного формата"""
    invalid_bytes = b'not an image'
    
    with pytest.raises(AIImagesError):
        ai_service._validate_image(invalid_bytes)


def test_create_demo_image(ai_service, sample_image_bytes):
    """Тест создания демо-изображения с watermark"""
    demo_image = ai_service._create_demo_image(sample_image_bytes, "TEST")
    
    # Проверяем, что вернулось изображение
    assert isinstance(demo_image, bytes)
    assert len(demo_image) > 0
    
    # Проверяем, что это валидное изображение
    img = Image.open(BytesIO(demo_image))
    assert img.format == 'JPEG'


@pytest.mark.asyncio
async def test_edit_hair_style_mock_mode(ai_service, sample_image_bytes):
    """Тест редактирования в mock режиме"""
    # Устанавливаем mock режим
    ai_service.api_key = ""
    
    result = await ai_service.edit_hair_style(
        image_bytes=sample_image_bytes,
        style_prompt="fade haircut",
        style_title="Fade"
    )
    
    # Проверяем, что вернулось изображение
    assert isinstance(result, bytes)
    assert len(result) > 0
    
    # Проверяем, что это валидное изображение
    img = Image.open(BytesIO(result))
    assert img.format == 'JPEG'


@pytest.mark.asyncio
async def test_edit_hair_style_with_mocked_api(ai_service, sample_image_bytes):
    """Тест редактирования с моком API"""
    # Устанавливаем API ключ
    ai_service.api_key = "test_key"
    
    # Мокаем успешный ответ API
    mock_response_data = {
        "predictions": [
            {
                "bytesBase64Encoded": base64.b64encode(sample_image_bytes).decode('utf-8')
            }
        ]
    }
    
    with patch.object(ai_service, '_make_request', new_callable=AsyncMock) as mock_request:
        mock_request.return_value = mock_response_data
        
        result = await ai_service.edit_hair_style(
            image_bytes=sample_image_bytes,
            style_prompt="fade haircut",
            style_title="Fade"
        )
        
        # Проверяем, что запрос был выполнен
        mock_request.assert_called_once()
        
        # Проверяем результат
        assert isinstance(result, bytes)
        assert result == sample_image_bytes


@pytest.mark.asyncio
async def test_edit_hair_style_api_error_fallback(ai_service, sample_image_bytes):
    """Тест обработки ошибки API с fallback на demo"""
    ai_service.api_key = "test_key"
    
    # Мокаем ошибку API
    with patch.object(ai_service, '_make_request', new_callable=AsyncMock) as mock_request:
        mock_request.side_effect = AIImagesError("API Error")
        
        result = await ai_service.edit_hair_style(
            image_bytes=sample_image_bytes,
            style_prompt="fade haircut",
            style_title="Fade"
        )
        
        # Должен вернуться демо-образ вместо ошибки
        assert isinstance(result, bytes)
        assert len(result) > 0


@pytest.mark.asyncio
async def test_generate_from_zero_mock_mode(ai_service):
    """Тест генерации в mock режиме"""
    ai_service.api_key = ""
    
    result = await ai_service.generate_from_zero("test prompt")
    
    # Проверяем, что вернулось изображение
    assert isinstance(result, bytes)
    assert len(result) > 0
    
    # Проверяем, что это валидное изображение
    img = Image.open(BytesIO(result))
    assert img.format == 'JPEG'


@pytest.mark.asyncio
async def test_generate_from_zero_with_mocked_api(ai_service, sample_image_bytes):
    """Тест генерации с моком API"""
    ai_service.api_key = "test_key"
    
    mock_response_data = {
        "predictions": [
            {
                "bytesBase64Encoded": base64.b64encode(sample_image_bytes).decode('utf-8')
            }
        ]
    }
    
    with patch.object(ai_service, '_make_request', new_callable=AsyncMock) as mock_request:
        mock_request.return_value = mock_response_data
        
        result = await ai_service.generate_from_zero("test prompt")
        
        mock_request.assert_called_once()
        assert isinstance(result, bytes)


def test_service_initialization():
    """Тест инициализации сервиса"""
    service = AIImagesService()
    
    assert hasattr(service, 'api_key')
    assert hasattr(service, 'model')
    assert hasattr(service, 'base_url')
    assert service.base_url == "https://generativelanguage.googleapis.com/v1beta"


if __name__ == "__main__":
    pytest.main([__file__, "-v"])

