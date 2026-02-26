/**
 * Telegram Mini Apps Utilities
 * Production-ready, SSR-safe, no crashes outside Telegram WebView
 */

export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
}

interface TelegramWebApp {
  initData: string;
  initDataUnsafe: {
    user?: TelegramUser;
    query_id?: string;
    auth_date?: number;
    hash?: string;
  };
  version: string;
  platform: string;
  colorScheme: 'light' | 'dark';
  themeParams: Record<string, string>;
  isExpanded: boolean;
  viewportHeight: number;
  viewportStableHeight: number;
  headerColor: string;
  backgroundColor: string;
  isClosingConfirmationEnabled: boolean;
  BackButton: {
    isVisible: boolean;
    onClick(callback: () => void): void;
    offClick(callback: () => void): void;
    show(): void;
    hide(): void;
  };
  MainButton: {
    text: string;
    color: string;
    textColor: string;
    isVisible: boolean;
    isActive: boolean;
    isProgressVisible: boolean;
    setText(text: string): void;
    onClick(callback: () => void): void;
    offClick(callback: () => void): void;
    show(): void;
    hide(): void;
    enable(): void;
    disable(): void;
    showProgress(leaveActive?: boolean): void;
    hideProgress(): void;
    setParams(params: { text?: string; color?: string; text_color?: string; is_active?: boolean; is_visible?: boolean }): void;
  };
  HapticFeedback: {
    impactOccurred(style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'): void;
    notificationOccurred(type: 'error' | 'success' | 'warning'): void;
    selectionChanged(): void;
  };
  openLink?: (url: string, options?: { try_instant_view?: boolean }) => void;
  openTelegramLink?: (url: string) => void;
  ready(): void;
  expand(): void;
  close(): void;
  sendData(data: string): void;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp: TelegramWebApp;
    };
  }
}

function getWebApp(): TelegramWebApp | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.Telegram?.WebApp;
}

export function isTelegramWebApp(): boolean {
  return !!getWebApp();
}

/**
 * Enhanced Telegram detection with user context validation.
 * Returns true only if running inside Telegram AND has valid user data.
 */
export function isValidTelegramContext(): boolean {
  const webApp = getWebApp();
  if (!webApp) return false;
  
  // Check if we have valid user data from initDataUnsafe
  const user = webApp.initDataUnsafe?.user;
  return !!(user && user.id);
}

let viewportVarsBound = false;

function syncTelegramViewportVars(webApp: TelegramWebApp): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--tg-viewport-height', `${webApp.viewportHeight}px`);
  root.style.setProperty('--tg-viewport-stable-height', `${webApp.viewportStableHeight}px`);
}

export function initTelegramWebApp(): void {
  const webApp = getWebApp();
  if (!webApp) {
    console.warn('[Telegram] Not running in Telegram WebApp - fallback mode');
    return;
  }

  try {
    webApp.ready();

    syncTelegramViewportVars(webApp);
    if (!viewportVarsBound && typeof window !== 'undefined') {
      viewportVarsBound = true;
      window.addEventListener('resize', () => {
        const wa = getWebApp();
        if (wa) syncTelegramViewportVars(wa);
      });
    }

    setTimeout(() => {
      try {
        webApp.expand();
        syncTelegramViewportVars(webApp);
        console.log('[Telegram] WebApp initialized and expanded');
      } catch (err) {
        console.warn('[Telegram] Expand failed:', err);
      }
    }, 100);
  } catch (error) {
    console.error('[Telegram] Initialization failed:', error);
  }
}

export function getTelegramUser(): TelegramUser | null {
  const webApp = getWebApp();
  if (!webApp) return null;
  return webApp.initDataUnsafe?.user ?? null;
}

export function openExternal(url: string): void {
  const webApp = getWebApp();
  if (webApp) {
    try {
      if (webApp.openTelegramLink) {
        webApp.openTelegramLink(url);
      } else if (webApp.openLink) {
        webApp.openLink(url);
      } else {
        window.open(url, '_blank');
      }
    } catch (err) {
      console.warn('[Telegram] openExternal failed, fallback to window.open:', err);
      window.open(url, '_blank');
    }
  } else {
    window.open(url, '_blank');
  }
}

/**
 * Автоматически отправляет сгенерированное фото в чат с ботом через backend API.
 * Убирает необходимость в Web Share API и download кнопках.
 * 
 * @param generatedImageId - ID сгенерированного изображения
 * @returns Promise<'success' | 'error'>
 */
export async function sendPhotoToTelegramChat(generatedImageId: string): Promise<'success' | 'error' | 'forbidden' | 'no_auth'> {
  try {
    console.log('[SendToTelegram] Starting auto-send to bot chat, imageId:', generatedImageId);
    
    // Проверяем наличие Telegram initData
    const { getTelegramAuthHeaders, hasTelegramAuth } = await import('./telegramAuth');
    
    if (!hasTelegramAuth()) {
      console.error('[SendToTelegram] No Telegram initData available');
      return 'no_auth';
    }
    
    // Получаем заголовки авторизации
    const authHeaders = getTelegramAuthHeaders();
    
    // Отправляем запрос на backend с обязательной авторизацией
    const response = await fetch(`/api/generated/${generatedImageId}/send-to-telegram`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[SendToTelegram] Backend error:', response.status, errorText);
      
      // Возвращаем специальный статус для 403 (нет подписки)
      if (response.status === 403) {
        return 'forbidden';
      }
      
      return 'error';
    }

    const result = await response.json();
    console.log('[SendToTelegram] Success:', result);
    
    // Показываем haptic feedback при успехе
    if (isTelegramWebApp()) {
      notificationFeedback('success');
    }
    
    return 'success';
  } catch (err) {
    console.error('[SendToTelegram] Error:', err);
    return 'error';
  }
}

export function showMainButton(text: string, onClick: () => void): void {
  const webApp = getWebApp();
  if (!webApp) return;
  const mainButton = webApp.MainButton;
  mainButton.text = text;
  mainButton.show();
  mainButton.enable();
  mainButton.onClick(onClick);
}

export function hideMainButton(): void {
  const webApp = getWebApp();
  if (!webApp) return;
  webApp.MainButton.hide();
}

export function hapticFeedback(type: 'light' | 'medium' | 'heavy' = 'medium'): void {
  const webApp = getWebApp();
  if (!webApp) return;
  webApp.HapticFeedback.impactOccurred(type);
}

export function notificationFeedback(type: 'error' | 'success' | 'warning'): void {
  const webApp = getWebApp();
  if (!webApp) return;
  webApp.HapticFeedback.notificationOccurred(type);
}

export function closeTelegramWebApp(): void {
  const webApp = getWebApp();
  if (!webApp) return;
  webApp.close();
}


