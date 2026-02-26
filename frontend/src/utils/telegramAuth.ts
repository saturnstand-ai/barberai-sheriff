/**
 * Telegram Mini App authentication utilities
 * Provides centralized access to Telegram initData for backend authorization
 */

export interface TelegramAuthHeaders {
  'X-Telegram-InitData': string;
}

/**
 * Get authentication headers required for backend API calls
 * @throws Error if Telegram initData is not available
 * @returns Headers object with X-Telegram-InitData
 */
export function getTelegramAuthHeaders(): TelegramAuthHeaders {
  const initData = window.Telegram?.WebApp?.initData;
  
  if (!initData) {
    throw new Error('Telegram initData missing');
  }
  
  return {
    'X-Telegram-InitData': initData,
  };
}

/**
 * Check if Telegram initData is available
 * @returns true if initData exists and is non-empty
 */
export function hasTelegramAuth(): boolean {
  const initData = window.Telegram?.WebApp?.initData;
  return Boolean(initData && initData.length > 0);
}
