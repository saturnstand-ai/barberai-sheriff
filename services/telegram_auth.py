"""
Telegram Mini App authentication utilities
Implements HMAC-SHA256 verification per Telegram Mini Apps documentation
"""
import hmac
import hashlib
import time
import json
import logging
from typing import Optional, Dict
from urllib.parse import parse_qs

logger = logging.getLogger(__name__)


class TelegramAuthError(Exception):
    """Raised when Telegram auth validation fails"""
    pass


def verify_init_data(init_data: str, bot_token: str, max_age_seconds: int = 86400) -> Dict:
    """
    Verify Telegram Mini App initData using HMAC-SHA256.
    
    Algorithm per Telegram docs:
    1. Parse initData as query string
    2. Extract hash and auth_date
    3. Build data_check_string (all params except hash, sorted alphabetically, "key=value\\n")
    4. secret_key = HMAC_SHA256(key="WebAppData", msg=bot_token)
    5. computed_hash = HMAC_SHA256(key=secret_key, msg=data_check_string) -> hex
    6. Compare hashes using constant-time comparison
    7. Check auth_date freshness
    
    Args:
        init_data: Raw initData string from Telegram WebApp
        bot_token: Bot token from TELEGRAM_TOKEN env
        max_age_seconds: Maximum age of initData (default 24h)
    
    Returns:
        Dict with user data: {user_id, first_name, username, ...}
    
    Raises:
        TelegramAuthError: If validation fails
    """
    if not init_data or not bot_token:
        raise TelegramAuthError("Missing init_data or bot_token")
    
    try:
        # Parse initData as query string
        parsed = parse_qs(init_data, keep_blank_values=True)
        
        # Extract hash
        received_hash = parsed.get('hash', [None])[0]
        if not received_hash:
            raise TelegramAuthError("Missing hash in initData")
        
        # Extract auth_date
        auth_date_str = parsed.get('auth_date', [None])[0]
        if not auth_date_str:
            raise TelegramAuthError("Missing auth_date in initData")
        
        auth_date = int(auth_date_str)
        
        # Check timestamp (prevent replay attacks)
        current_time = int(time.time())
        age = current_time - auth_date
        if age > max_age_seconds:
            logger.warning(f"Telegram auth: initData too old (age: {age}s, max: {max_age_seconds}s)")
            raise TelegramAuthError("initData expired")
        
        if age < -300:  # Защита от времени из будущего (5 минут tolerance)
            logger.warning(f"Telegram auth: initData from future (age: {age}s)")
            raise TelegramAuthError("Invalid auth_date")
        
        # Build data_check_string (all params except hash, sorted alphabetically)
        data_check_arr = []
        for key in sorted(parsed.keys()):
            if key == 'hash':
                continue
            value = parsed[key][0]
            data_check_arr.append(f"{key}={value}")
        
        data_check_string = '\n'.join(data_check_arr)
        
        # Compute secret_key = HMAC_SHA256(bot_token, "WebAppData")
        secret_key = hmac.new(
            key="WebAppData".encode('utf-8'),
            msg=bot_token.encode('utf-8'),
            digestmod=hashlib.sha256
        ).digest()
        
        # Compute hash = HMAC_SHA256(secret_key, data_check_string)
        computed_hash = hmac.new(
            key=secret_key,
            msg=data_check_string.encode('utf-8'),
            digestmod=hashlib.sha256
        ).hexdigest()
        
        # Compare hashes (constant-time comparison)
        if not hmac.compare_digest(computed_hash, received_hash):
            logger.warning("Telegram auth: invalid hash signature")
            raise TelegramAuthError("Invalid signature")
        
        # Extract user data
        user_json = parsed.get('user', [None])[0]
        if not user_json:
            raise TelegramAuthError("Missing user data in initData")
        
        user_data = json.loads(user_json)
        
        # Return parsed user data
        result = {
            'user_id': user_data.get('id'),
            'first_name': user_data.get('first_name'),
            'last_name': user_data.get('last_name'),
            'username': user_data.get('username'),
            'language_code': user_data.get('language_code'),
            'auth_date': auth_date
        }
        
        logger.info(f"Telegram auth: user {result['user_id']} authenticated successfully")
        return result
        
    except TelegramAuthError:
        raise
    except (ValueError, KeyError, json.JSONDecodeError) as e:
        logger.warning(f"Telegram auth: invalid initData format: {e}")
        raise TelegramAuthError("Invalid initData format")
    except Exception as e:
        logger.error(f"Telegram auth: unexpected error: {e}")
        raise TelegramAuthError("Authentication failed")
