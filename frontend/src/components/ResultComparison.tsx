import React, { useEffect, useState, memo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLiteModeContext } from '../hooks/useLiteMode';
import { PremiumButton } from './ui/PremiumButton';
import { RotateCcw } from 'lucide-react';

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
        <PremiumButton onClick={onTryAnother} variant="secondary" className="mt-4 h-auto py-2 text-sm">Попробовать снова</PremiumButton>
      </div>
    );
  }
  
  if (!isDualView && !resultImage) {
    console.error('[ResultComparison] Single view mode but missing result');
    return (
      <div className="text-center p-8 bg-red-500/10 border border-red-500/30 rounded-lg">
        <p className="text-red-400">Ошибка: результат не получен. Попробуйте ещё раз.</p>
        <PremiumButton onClick={onTryAnother} variant="secondary" className="mt-4 h-auto py-2 text-sm">Попробовать снова</PremiumButton>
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

        {/* Apple-style segmented control for ДО/ПОСЛЕ toggle */}
        <div className="flex justify-center">
          <div className="inline-flex p-1 bg-black/40 backdrop-blur-md rounded-xl border border-white/10">
            <button
              onClick={() => setShowOriginal(false)}
              className={`px-6 py-2 rounded-lg text-sm font-semibold transition-all duration-200 ${
                !showOriginal
                  ? 'bg-white/90 text-black shadow-lg'
                  : 'text-white/60 hover:text-white/80'
              }`}
            >
              ПОСЛЕ
            </button>
            <button
              onClick={() => setShowOriginal(true)}
              className={`px-6 py-2 rounded-lg text-sm font-semibold transition-all duration-200 ${
                showOriginal
                  ? 'bg-white/90 text-black shadow-lg'
                  : 'text-white/60 hover:text-white/80'
              }`}
            >
              ДО
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4">
          {/* Фронтальный ракурс */}
          <motion.div 
            className="relative rounded-2xl border border-white/10 bg-black/60"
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

              <div className="absolute inset-x-3 top-3 flex justify-between text-[11px] font-semibold pointer-events-none z-20">
                <span className="px-2.5 py-1 rounded-lg bg-black/60 text-white/90 backdrop-blur-sm border border-white/10 shadow-lg">
                  Спереди
                </span>
                <motion.span
                  key={showOriginal ? 'front-before' : 'front-after'}
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
                  className={`px-2.5 py-1 rounded-lg backdrop-blur-md border shadow-lg ${
                    showOriginal ? 'bg-white/90 text-black border-white/40' : 'bg-black/60 text-white/90 border-white/10'
                  }`}
                >
                  {showOriginal ? 'ДО' : 'ПОСЛЕ'}
                </motion.span>
              </div>
            </div>
          </motion.div>

          {/* Профильный ракурс */}
          <motion.div 
            className="relative rounded-2xl border border-white/10 bg-black/60"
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

              <div className="absolute inset-x-3 top-3 flex justify-between text-[11px] font-semibold pointer-events-none z-20">
                <span className="px-2.5 py-1 rounded-lg bg-black/60 text-white/90 backdrop-blur-sm border border-white/10 shadow-lg">
                  Сбоку
                </span>
                <motion.span
                  key={showOriginal ? 'profile-before' : 'profile-after'}
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
                  className={`px-2.5 py-1 rounded-lg backdrop-blur-md border shadow-lg ${
                    showOriginal ? 'bg-white/90 text-black border-white/40' : 'bg-black/60 text-white/90 border-white/10'
                  }`}
                >
                  {showOriginal ? 'ДО' : 'ПОСЛЕ'}
                </motion.span>
              </div>
            </div>
          </motion.div>
        </div>

          {/* Кнопки действий */}
          <div className="space-y-3">
            {/* Кнопка скачать */}
            <PremiumButton
              fullWidth
              onClick={onDownload}
              variant="primary"
            >
              Скачать в Telegram
            </PremiumButton>

            {/* Кнопка попробовать ещё */}
            <PremiumButton
              fullWidth
              onClick={onTryAnother}
              variant="secondary"
            >
              <RotateCcw className="w-5 h-5" />
              Попробовать другой вариант
            </PremiumButton>
          </div>
        </motion.div>
      );
    }

    // Рендерим single view (обычный режим - один ракурс)
    // Оптимизировано для мобильных устройств (Android Telegram)
    return (
      <div className="space-y-4">
        {/* Apple-style segmented control for ДО/ПОСЛЕ toggle */}
        {originalImage && (
          <div className="flex justify-center">
            <div className="inline-flex p-1 bg-black/40 backdrop-blur-md rounded-xl border border-white/10">
              <button
                onClick={() => setShowOriginal(false)}
                className={`px-6 py-2 rounded-lg text-sm font-semibold transition-all duration-200 ${
                  !showOriginal
                    ? 'bg-white/90 text-black shadow-lg'
                    : 'text-white/60 hover:text-white/80'
                }`}
              >
                ПОСЛЕ
              </button>
              <button
                onClick={() => setShowOriginal(true)}
                className={`px-6 py-2 rounded-lg text-sm font-semibold transition-all duration-200 ${
                  showOriginal
                    ? 'bg-white/90 text-black shadow-lg'
                    : 'text-white/60 hover:text-white/80'
                }`}
              >
                ДО
              </button>
            </div>
          </div>
        )}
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
              {/* Enhanced Badge показывающий ДО/ПОСЛЕ - more visible and premium */}
              {originalImage && (
                <div className="absolute top-4 right-4 z-20 pointer-events-none">
                  <motion.div
                    key={showOriginal ? 'badge-before' : 'badge-after'}
                    initial={{ opacity: 0, scale: 0.85, y: -4 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
                    className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold tracking-wide backdrop-blur-md border shadow-lg ${
                      showOriginal 
                        ? 'bg-white/90 text-black border-white/40 shadow-[0_4px_12px_rgba(255,255,255,0.25)]' 
                        : 'bg-black/70 text-white border-white/20 shadow-[0_4px_12px_rgba(0,0,0,0.4)]'
                    }`}
                    style={{
                      textShadow: showOriginal ? '0 1px 2px rgba(0,0,0,0.1)' : '0 1px 2px rgba(0,0,0,0.3)'
                    }}
                  >
                    {showOriginal ? 'ДО' : 'ПОСЛЕ'}
                  </motion.div>
                </div>
              )}
            </>
          ) : (
            <div className="py-20 text-white/40">Загрузка...</div>
          )}
        </div>
      </div>

      {/* Кнопки действий - всегда видны */}
      <div className="space-y-3 pb-safe">
        <PremiumButton
          fullWidth
          onClick={onDownload}
          variant="primary"
        >
          Скачать в Telegram
        </PremiumButton>

        {/* Кнопка попробовать ещё */}
        <PremiumButton
          fullWidth
          onClick={onTryAnother}
          variant="secondary"
        >
          <RotateCcw className="w-5 h-5" />
          Попробовать другой вариант
        </PremiumButton>
      </div>
    </div>
  );
};

// Мемоизируем для предотвращения лишних ре-рендеров
export const ResultComparison = memo(ResultComparisonComponent);
