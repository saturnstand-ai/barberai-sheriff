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
  
  // ID сгенерированного изображения для скачивания
  generatedImageId?: string;
  
  onDownload: () => void;
  onTryAnother: () => void;
}

const ResultComparisonComponent: React.FC<ResultComparisonProps> = ({
  originalImage,
  resultImage,
  frontOriginalImage,
  frontResultImage,
  profileOriginalImage,
  profileResultImage,
  // generatedImageId используется в родительском компоненте для скачивания
  onDownload,
  onTryAnother,
}) => {
  const [showOriginal, setShowOriginal] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const [longPressTimer, setLongPressTimer] = useState<number | null>(null);
  const [isLongPressActive, setIsLongPressActive] = useState(false);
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
                style={{ touchAction: isLongPressActive ? 'none' : 'pan-y' }}
                onPointerDown={(e) => {
                  e.preventDefault();
                  const timer = setTimeout(() => {
                    setIsLongPressActive(true);
                    setShowOriginal(true);
                  }, 200);
                  setLongPressTimer(timer);
                }}
                onPointerUp={() => {
                  if (longPressTimer) {
                    clearTimeout(longPressTimer);
                    setLongPressTimer(null);
                  }
                  setIsLongPressActive(false);
                  setShowOriginal(false);
                }}
                onPointerLeave={() => {
                  if (longPressTimer) {
                    clearTimeout(longPressTimer);
                    setLongPressTimer(null);
                  }
                  setIsLongPressActive(false);
                  setShowOriginal(false);
                }}
                onPointerCancel={() => {
                  if (longPressTimer) {
                    clearTimeout(longPressTimer);
                    setLongPressTimer(null);
                  }
                  setIsLongPressActive(false);
                  setShowOriginal(false);
                }}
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
                style={{ touchAction: isLongPressActive ? 'none' : 'pan-y' }}
                onPointerDown={(e) => {
                  e.preventDefault();
                  const timer = setTimeout(() => {
                    setIsLongPressActive(true);
                    setShowOriginal(true);
                  }, 200);
                  setLongPressTimer(timer);
                }}
                onPointerUp={() => {
                  if (longPressTimer) {
                    clearTimeout(longPressTimer);
                    setLongPressTimer(null);
                  }
                  setIsLongPressActive(false);
                  setShowOriginal(false);
                }}
                onPointerLeave={() => {
                  if (longPressTimer) {
                    clearTimeout(longPressTimer);
                    setLongPressTimer(null);
                  }
                  setIsLongPressActive(false);
                  setShowOriginal(false);
                }}
                onPointerCancel={() => {
                  if (longPressTimer) {
                    clearTimeout(longPressTimer);
                    setLongPressTimer(null);
                  }
                  setIsLongPressActive(false);
                  setShowOriginal(false);
                }}
              />
            </div>
          </motion.div>
        </div>

        {/* Кнопки действий */}
        <div className="space-y-3">
          {/* Кнопка скачать - теперь на всю ширину */}
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onDownload}
            className="w-full btn-primary flex items-center justify-center gap-2 shadow-amber-500/30"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Скачать
          </motion.button>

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
              <AnimatePresence mode="wait">
                <motion.img
                  key={showOriginal ? 'single-original' : 'single-result'}
                  src={showOriginal && originalImage ? originalImage : resultImage}
                  alt={showOriginal ? "Оригинал" : "Результат"}
                  className="w-full h-full object-contain rounded-2xl"
                  style={{ maxHeight: '65vh' }}
                  loading="eager"
                  decoding="sync"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25, ease: "easeOut" }}
                  onLoad={() => {
                    console.log('[ResultComparison] Image loaded:', showOriginal ? 'original' : 'result');
                  }}
                  onError={(e) => {
                    const img = e.target as HTMLImageElement;
                    console.error('[ResultComparison] Image load error:', img.src.substring(0, 100));
                  }}
                />
              </AnimatePresence>
              {/* Overlay для hold-to-compare */}
              {originalImage && (
                <div
                  className="absolute inset-0 z-10 cursor-pointer"
                  style={{ touchAction: isLongPressActive ? 'none' : 'pan-y' }}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    const timer = setTimeout(() => {
                      setIsLongPressActive(true);
                      setShowOriginal(true);
                    }, 200);
                    setLongPressTimer(timer);
                  }}
                  onPointerUp={() => {
                    if (longPressTimer) {
                      clearTimeout(longPressTimer);
                      setLongPressTimer(null);
                    }
                    setIsLongPressActive(false);
                    setShowOriginal(false);
                  }}
                  onPointerLeave={() => {
                    if (longPressTimer) {
                      clearTimeout(longPressTimer);
                      setLongPressTimer(null);
                    }
                    setIsLongPressActive(false);
                    setShowOriginal(false);
                  }}
                  onPointerCancel={() => {
                    if (longPressTimer) {
                      clearTimeout(longPressTimer);
                      setLongPressTimer(null);
                    }
                    setIsLongPressActive(false);
                    setShowOriginal(false);
                  }}
                />
              )}
              {/* Badge показывающий BEFORE/AFTER */}
              {originalImage && (
                <div className="absolute top-3 right-3 z-20 pointer-events-none">
                  <motion.span 
                    key={showOriginal ? 'badge-before' : 'badge-after'}
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className={`px-2 py-1 rounded-full text-xs font-semibold shadow-lg ${
                      showOriginal ? 'bg-white/80 text-black' : 'bg-black/60 text-white'
                    }`}
                  >
                    {showOriginal ? 'ДО' : 'ПОСЛЕ'}
                  </motion.span>
                </div>
              )}
            </>
          ) : (
            <div className="py-20 text-white/40">Загрузка...</div>
          )}
        </div>
        
        {/* Подсказка для сравнения */}
      </div>

      {/* Кнопки действий - всегда видны */}
      <div className="space-y-3 pb-safe">
        {/* Кнопка скачать - теперь на всю ширину */}
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={onDownload}
          className="w-full btn-primary flex items-center justify-center gap-2 py-3 shadow-amber-500/30"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2m-4-4l-4 4m0 0l-4-4m4 4V4" />
          </svg>
          Скачать
        </motion.button>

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
