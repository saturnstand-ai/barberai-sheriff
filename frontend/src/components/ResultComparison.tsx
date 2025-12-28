import React, { useEffect, useState, memo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLiteModeContext } from '../hooks/useLiteMode';

interface ResultComparisonProps {
  // Режим 1: одно изображение (оригинальный режим)
  originalImage?: string;
  resultImage?: string;
  
  // Режим 2: два изображения (dual view: фронт + профиль)
  frontOriginalImage?: string;
  frontResultImage?: string;
  profileOriginalImage?: string;
  profileResultImage?: string;
  
  // ID сгенерированного изображения для отправки в Telegram
  generatedImageId?: string;
  
  onDownload: () => void;
  onTryAnother: () => void;
  onSendToTelegram?: () => void;
}

const ResultComparisonComponent: React.FC<ResultComparisonProps> = ({
  originalImage,
  resultImage,
  frontOriginalImage,
  frontResultImage,
  profileOriginalImage,
  profileResultImage,
  // generatedImageId используется в родительском компоненте для onSendToTelegram
  onDownload,
  onTryAnother,
  onSendToTelegram,
}) => {
  const [showOriginal, setShowOriginal] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  // Lite mode context доступен для будущих оптимизаций
  useLiteModeContext();
  
  // Определяем режим: dual view или single
  const isDualView = Boolean(frontResultImage && profileResultImage);
  
  // Cache-busting: добавляем timestamp к URL для предотвращения кэширования браузером
  const addCacheBuster = (url: string | undefined) => {
    if (!url) return url;
    // Если это data: URL (base64), возвращаем как есть
    if (url.startsWith('data:')) return url;
    // Иначе добавляем timestamp
    const separator = url.includes('?') ? '&' : '?';
    return `${url}${separator}_t=${Date.now()}`;
  };

  useEffect(() => {
    setCelebrate(true);
    const timeout = setTimeout(() => setCelebrate(false), 900);
    return () => clearTimeout(timeout);
  }, [resultImage, frontResultImage, profileResultImage]);
  
  // Валидация: проверяем, что результаты действительно есть
  if (isDualView && (!frontResultImage || !profileResultImage)) {
    console.error('[ResultComparison] Dual view mode but missing results:', {
      frontResultImage: !!frontResultImage,
      profileResultImage: !!profileResultImage
    });
    return (
      <div className="text-center p-8 bg-red-500/10 border border-red-500/30 rounded-lg">
        <p className="text-red-400">Ошибка: результаты не получены. Попробуйте ещё раз.</p>
        <button onClick={onTryAnother} className="mt-4 btn-secondary">Попробовать снова</button>
      </div>
    );
  }
  
  if (!isDualView && !resultImage) {
    console.error('[ResultComparison] Single view mode but missing result');
    return (
      <div className="text-center p-8 bg-red-500/10 border border-red-500/30 rounded-lg">
        <p className="text-red-400">Ошибка: результат не получен. Попробуйте ещё раз.</p>
        <button onClick={onTryAnother} className="mt-4 btn-secondary">Попробовать снова</button>
      </div>
    );
  }

  // Рендерим dual view (два ракурса)
  if (isDualView) {
    return (
      <motion.div
        layout
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-6"
      >
        <AnimatePresence>
          {celebrate && (
            <motion.div
              initial={{ opacity: 0, scale: 0.4 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className="flex justify-center"
            >
              <div className="px-4 py-2 rounded-full bg-amber-400 text-black text-sm font-semibold shadow-lg">
                ✂️ Два ракурса готовы!
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="grid grid-cols-1 gap-4">
          {/* Фронтальный ракурс */}
          <motion.div 
            className="relative rounded-2xl border border-white/10 bg-black/60 shadow-2xl shadow-black/60"
            animate={celebrate ? {
              boxShadow: [
                '0 0 20px rgba(251, 191, 36, 0.3)',
                '0 0 40px rgba(251, 191, 36, 0.6)',
                '0 0 20px rgba(251, 191, 36, 0.3)'
              ]
            } : {}}
            transition={{ duration: 1.5, ease: "easeInOut" }}
          >
            <div className="relative aspect-square flex items-center justify-center p-2">
              <AnimatePresence mode="wait">
                <motion.img
                  key={showOriginal ? 'front-original' : 'front-result'}
                  src={showOriginal ? addCacheBuster(frontOriginalImage) : addCacheBuster(frontResultImage)}
                  alt={showOriginal ? 'Фронт: оригинал' : 'Фронт: результат'}
                  className="max-w-full max-h-full object-contain rounded-2xl relative z-0"
                  loading="lazy"
                  decoding="async"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.3 }}
                  onLoad={() => console.log('[ResultComparison] Front image loaded:', showOriginal ? 'original' : 'result')}
                  onError={(e) => console.error('[ResultComparison] Front image error:', (e.target as HTMLImageElement).src)}
                />
              </AnimatePresence>

              <div className="absolute inset-x-3 top-3 flex justify-between text-[10px] font-semibold text-white/80 pointer-events-none z-20">
                <span className="px-2 py-0.5 rounded-full bg-amber-400/90 text-black shadow-lg">
                  📷 Спереди
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] shadow-lg ${
                    showOriginal ? 'bg-white/70 text-black' : 'bg-black/50'
                  }`}
                >
                  {showOriginal ? 'BEFORE' : 'AFTER'}
                </span>
              </div>

              <div
                className="absolute inset-0 z-10 cursor-pointer active:cursor-grabbing"
                style={{ touchAction: 'none' }}
                onPointerDown={() => setShowOriginal(true)}
                onPointerUp={() => setShowOriginal(false)}
                onPointerLeave={() => setShowOriginal(false)}
                onPointerCancel={() => setShowOriginal(false)}
              />
            </div>
          </motion.div>

          {/* Профильный ракурс */}
          <motion.div 
            className="relative rounded-2xl border border-white/10 bg-black/60 shadow-xl shadow-black/60"
            animate={celebrate ? {
              boxShadow: [
                '0 0 15px rgba(168, 85, 247, 0.25)',
                '0 0 30px rgba(168, 85, 247, 0.5)',
                '0 0 15px rgba(168, 85, 247, 0.25)'
              ]
            } : {}}
            transition={{ duration: 1.2, ease: "easeInOut", delay: 0.15 }}
          >
            <div className="relative aspect-square flex items-center justify-center p-2">
              <AnimatePresence mode="wait">
                <motion.img
                  key={showOriginal ? 'profile-original' : 'profile-result'}
                  src={showOriginal ? addCacheBuster(profileOriginalImage) : addCacheBuster(profileResultImage)}
                  alt={showOriginal ? 'Профиль: оригинал' : 'Профиль: результат'}
                  className="max-w-full max-h-full object-contain rounded-2xl relative z-0"
                  loading="lazy"
                  decoding="async"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.25, ease: "easeOut" }}
                  onLoad={() => console.log('[ResultComparison] Profile image loaded:', showOriginal ? 'original' : 'result')}
                  onError={(e) => console.error('[ResultComparison] Profile image error:', (e.target as HTMLImageElement).src)}
                />
              </AnimatePresence>

              <div className="absolute inset-x-3 top-3 flex justify-between text-[10px] font-semibold text-white/80 pointer-events-none z-20">
                <span className="px-2 py-0.5 rounded-full bg-purple-400/90 text-black shadow-lg">
                  📷 Сбоку
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] shadow-lg ${
                    showOriginal ? 'bg-white/70 text-black' : 'bg-black/50'
                  }`}
                >
                  {showOriginal ? 'BEFORE' : 'AFTER'}
                </span>
              </div>

              <div
                className="absolute inset-0 z-10 cursor-pointer active:cursor-grabbing"
                style={{ touchAction: 'none' }}
                onPointerDown={() => setShowOriginal(true)}
                onPointerUp={() => setShowOriginal(false)}
                onPointerLeave={() => setShowOriginal(false)}
                onPointerCancel={() => setShowOriginal(false)}
              />
            </div>
          </motion.div>
        </div>

        <div className="text-center text-xs text-white/60">
          Удерживай палец/курсор на изображении, чтобы увидеть оригинал
        </div>

        {/* Кнопки действий */}
        <div className="space-y-3">
          {/* Основные кнопки */}
          <div className="grid grid-cols-2 gap-3">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={onDownload}
              className="btn-primary flex items-center justify-center gap-2 shadow-amber-500/30"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              Скачать
            </motion.button>

            {onSendToTelegram && (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={onSendToTelegram}
                className="btn-primary flex items-center justify-center gap-2 bg-[#0088cc] hover:bg-[#0077b5] border-[#0088cc]"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.74-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .37z"/>
                </svg>
                В Telegram
              </motion.button>
            )}
          </div>

          {/* Кнопка попробовать ещё */}
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onTryAnother}
            className="w-full btn-secondary flex items-center justify-center gap-2 backdrop-blur-md"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v6h6M20 20v-6h-6M5 19l4.5-4.5M19 5l-4.5 4.5" />
            </svg>
            Попробовать ещё
          </motion.button>
        </div>
      </motion.div>
    );
  }

  // Рендерим single view (обычный режим - один ракурс)
  // Оптимизировано для мобильных устройств (Android Telegram)
  return (
    <div className="space-y-4">
      {/* Результат - главный фокус */}
      <div className="flex flex-col items-center">
        <div 
          className="w-full bg-black/40 rounded-2xl flex items-center justify-center overflow-hidden border border-white/10 relative"
          style={{ maxHeight: '65vh' }}
        >
          {resultImage ? (
            <>
              <img
                src={showOriginal && originalImage ? originalImage : resultImage}
                alt={showOriginal ? "Оригинал" : "Результат"}
                className="w-full h-full object-contain rounded-2xl"
                style={{ maxHeight: '65vh' }}
                loading="eager"
                decoding="sync"
                onLoad={() => {
                  console.log('[ResultComparison] Image loaded:', showOriginal ? 'original' : 'result');
                }}
                onError={(e) => {
                  const img = e.target as HTMLImageElement;
                  console.error('[ResultComparison] Image load error:', img.src.substring(0, 100));
                }}
              />
              {/* Overlay для hold-to-compare */}
              {originalImage && (
                <div
                  className="absolute inset-0 z-10 cursor-pointer"
                  style={{ touchAction: 'none' }}
                  onPointerDown={() => setShowOriginal(true)}
                  onPointerUp={() => setShowOriginal(false)}
                  onPointerLeave={() => setShowOriginal(false)}
                  onPointerCancel={() => setShowOriginal(false)}
                />
              )}
              {/* Badge показывающий BEFORE/AFTER */}
              {originalImage && (
                <div className="absolute top-3 right-3 z-20 pointer-events-none">
                  <span className={`px-2 py-1 rounded-full text-xs font-semibold shadow-lg ${
                    showOriginal ? 'bg-white/80 text-black' : 'bg-black/60 text-white'
                  }`}>
                    {showOriginal ? 'ДО' : 'ПОСЛЕ'}
                  </span>
                </div>
              )}
            </>
          ) : (
            <div className="py-20 text-white/40">Загрузка...</div>
          )}
        </div>
        
        {/* Подсказка для сравнения */}
        {originalImage && (
          <p className="mt-2 text-xs text-white/50 text-center">
            Удерживайте для сравнения с оригиналом
          </p>
        )}
      </div>

      {/* Кнопки действий - всегда видны */}
      <div className="space-y-3 pb-safe">
        {/* Основные кнопки */}
        <div className="grid grid-cols-2 gap-3">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onDownload}
            className="btn-primary flex items-center justify-center gap-2 py-3 shadow-amber-500/30"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Скачать
          </motion.button>

          {onSendToTelegram ? (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={onSendToTelegram}
              className="btn-primary flex items-center justify-center gap-2 py-3 bg-[#0088cc] hover:bg-[#0077b5] border-[#0088cc]"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.74-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .37z"/>
              </svg>
              В Telegram
            </motion.button>
          ) : (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                // Открыть бота в Telegram
                const webApp = (window as any).Telegram?.WebApp;
                if (webApp?.openTelegramLink) {
                  webApp.openTelegramLink('https://t.me/Sheriff_AI_bot?startapp=1');
                } else {
                  window.open('https://t.me/Sheriff_AI_bot?startapp=1', '_blank');
                }
              }}
              className="btn-secondary flex items-center justify-center gap-2 py-3 opacity-80"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.74-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .37z"/>
              </svg>
              Открыть в TG
            </motion.button>
          )}
        </div>

        {/* Кнопка попробовать ещё */}
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={onTryAnother}
          className="w-full btn-secondary flex items-center justify-center gap-2 py-3 backdrop-blur-md"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v6h6M20 20v-6h-6M5 19l4.5-4.5M19 5l-4.5 4.5" />
          </svg>
          Попробовать ещё
        </motion.button>
      </div>
    </div>
  );
};

// Мемоизируем для предотвращения лишних ре-рендеров
export const ResultComparison = memo(ResultComparisonComponent);
