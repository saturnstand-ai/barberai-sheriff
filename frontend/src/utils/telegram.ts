/**
 * Утилиты для работы с Telegram Mini Apps
 */
import type { TelegramWebAppData, TelegramUser } from '../types';

// Расширяем window для TypeScript
declare global {
  interface Window {
    Telegram?: {
      WebApp: {
        initData: string;
        initDataUnsafe: TelegramWebAppData;
        ready: () => void;
        expand: () => void;
        close: () => void;
        openLink: (url: string, options?: { try_instant_view?: boolean }) => void;
        MainButton: {
          text: string;
          color: string;
          textColor: string;
          isVisible: boolean;
          isActive: boolean;
          show: () => void;
          hide: () => void;
          enable: () => void;
          disable: () => void;
          onClick: (callback: () => void) => void;
          offClick: (callback: () => void) => void;
        };
        BackButton: {
          isVisible: boolean;
          show: () => void;
          hide: () => void;
          onClick: (callback: () => void) => void;
          offClick: (callback: () => void) => void;
        };
        HapticFeedback: {
          impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
          notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
          selectionChanged: () => void;
        };
        themeParams: {
          bg_color?: string;
          text_color?: string;
          hint_color?: string;
          link_color?: string;
          button_color?: string;
          button_text_color?: string;
        };
      };
    };
  }
}

/**
 * Проверить, запущено ли приложение в Telegram
 */
export function isTelegramWebApp(): boolean {
  return typeof window !== 'undefined' && !!window.Telegram?.WebApp;
}

/**
 * Получить данные пользователя из Telegram
 */
export function getTelegramUser(): TelegramUser | null {
  if (!isTelegramWebApp()) {
    return null;
  }

  const user = window.Telegram?.WebApp.initDataUnsafe?.user;
  return user || null;
}

/**
 * Инициализировать Telegram WebApp
 * КРИТИЧНО: вызывать ready() ДО любых других операций
 */
export function initTelegramWebApp(): void {
  if (!isTelegramWebApp()) {
    console.warn('[Telegram] Not running in Telegram WebApp - fallback mode');
    return;
  }

  try {
    const webApp = window.Telegram!.WebApp;
    
    // КРИТИЧНО: ready() ПЕРВЫМ делом
    webApp.ready();
    
    // Только после ready() делаем expand
    setTimeout(() => {
      try {
        webApp.expand();
        console.log('[Telegram] WebApp initialized and expanded');
      } catch (err) {
        console.warn('[Telegram] Expand failed:', err);
      }
    }, 100);
  } catch (error) {
    console.error('[Telegram] Initialization failed:', error);
  }
}

/**
 * Показать Main Button
 */
export function showMainButton(text: string, onClick: () => void): void {
  if (!isTelegramWebApp()) return;

  const mainButton = window.Telegram!.WebApp.MainButton;
  mainButton.text = text;
  mainButton.show();
  mainButton.enable();
  mainButton.onClick(onClick);
}

/**
 * Скрыть Main Button
 */
export function hideMainButton(): void {
  if (!isTelegramWebApp()) return;
  window.Telegram!.WebApp.MainButton.hide();
}

/**
 * Haptic feedback
 */
export function hapticFeedback(type: 'light' | 'medium' | 'heavy' = 'medium'): void {
  if (!isTelegramWebApp()) return;
  window.Telegram!.WebApp.HapticFeedback.impactOccurred(type);
}

/**
 * Notification feedback
 */
export function notificationFeedback(type: 'error' | 'success' | 'warning'): void {
  if (!isTelegramWebApp()) return;
  window.Telegram!.WebApp.HapticFeedback.notificationOccurred(type);
}

/**
 * Закрыть Mini App
 */
export function closeTelegramWebApp(): void {
  if (!isTelegramWebApp()) return;
  window.Telegram!.WebApp.close();
}

/**
 * Получить mock пользователя для разработки
 */
export function getMockUser(): TelegramUser {
  return {
    id: 123456789,
    first_name: 'Test',
    last_name: 'User',
    username: 'testuser',
  };
}


