"""
Smoke tests для верификации фикса 401 + Download + Hold-to-compare
"""
import pytest
import sys
import os

# Add parent directory to path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


class TestConfigFix:
    """Тесты для config.py"""
    
    def test_telegram_auth_required_default_is_true(self):
        """TELEGRAM_AUTH_REQUIRED должен быть True по умолчанию"""
        # Сбрасываем env переменную если установлена
        old_value = os.environ.pop("TELEGRAM_AUTH_REQUIRED", None)
        
        try:
            # Перезагружаем config
            import importlib
            import config
            importlib.reload(config)
            
            # Проверяем что default = True
            assert config.config.TELEGRAM_AUTH_REQUIRED == True, \
                f"TELEGRAM_AUTH_REQUIRED должен быть True по умолчанию, но получили {config.config.TELEGRAM_AUTH_REQUIRED}"
        finally:
            # Восстанавливаем env
            if old_value is not None:
                os.environ["TELEGRAM_AUTH_REQUIRED"] = old_value


class TestTelegramAuthLogic:
    """Тесты для логики Telegram auth"""
    
    def test_require_telegram_user_raises_401_when_no_init_data(self):
        """require_telegram_user должен выбрасывать 401 когда нет initData"""
        from fastapi import HTTPException
        from web_app import require_telegram_user
        import asyncio
        
        # Убеждаемся что auth включен
        import config
        original = config.config.TELEGRAM_AUTH_REQUIRED
        config.config.TELEGRAM_AUTH_REQUIRED = True
        
        try:
            # Вызываем без initData
            with pytest.raises(HTTPException) as exc_info:
                asyncio.run(require_telegram_user(
                    x_telegram_init_data=None,
                    authorization=None,
                    init_data_query=None
                ))
            
            assert exc_info.value.status_code == 401
        finally:
            config.config.TELEGRAM_AUTH_REQUIRED = original


class TestFrontendFiles:
    """Тесты для frontend файлов (проверка что файлы существуют и содержат нужный код)"""
    
    def test_telegram_ts_has_openlink_for_telegram(self):
        """telegram.ts должен использовать openLink для Telegram WebView"""
        with open("frontend/src/lib/telegram.ts", "r", encoding="utf-8") as f:
            content = f.read()
        
        # Проверяем что есть проверка inTelegram и openLink
        assert "if (inTelegram && webApp.openLink)" in content, \
            "telegram.ts должен проверять inTelegram и использовать openLink"
        
        # Проверяем что openLink вызывается с try_instant_view: false
        assert "try_instant_view: false" in content, \
            "openLink должен вызываться с try_instant_view: false"
    
    def test_result_comparison_has_overlay_for_single_view(self):
        """ResultComparison.tsx должен иметь overlay для single view"""
        with open("frontend/src/components/ResultComparison.tsx", "r", encoding="utf-8") as f:
            content = f.read()
        
        # Проверяем что есть overlay для hold-to-compare
        assert "Overlay для hold-to-compare" in content, \
            "ResultComparison.tsx должен иметь overlay для hold-to-compare в single view"
        
        # Проверяем что есть pointer events
        assert "onPointerDown" in content, \
            "ResultComparison.tsx должен использовать pointer events"
        
        # Проверяем что есть touchAction: none
        assert "touchAction: 'none'" in content or 'touchAction: "none"' in content, \
            "ResultComparison.tsx должен иметь touchAction: none"


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
