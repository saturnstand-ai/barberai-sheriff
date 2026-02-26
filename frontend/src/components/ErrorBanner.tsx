import React from 'react';
import { motion } from 'framer-motion';
import { PremiumButton } from './ui/PremiumButton';

interface ErrorBannerProps {
  message: string;
  tone?: 'soft' | 'hard';
  onRetry: () => void;
  retryLabel?: string;
}

export const ErrorBanner: React.FC<ErrorBannerProps> = ({
  message,
  tone = 'soft',
  onRetry,
  retryLabel,
}) => {
  // Определяем текст кнопки в зависимости от типа ошибки
  const buttonText = retryLabel || (tone === 'hard' ? 'Попробовать другое фото' : 'Попробовать ещё раз');
  
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      className={`rounded-3xl border px-5 py-6 shadow-2xl space-y-4 ${
        tone === 'hard'
          ? 'border-red-500/40 bg-red-500/10'
          : 'border-amber-500/30 bg-amber-500/10'
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`w-10 h-10 rounded-2xl flex items-center justify-center text-xl flex-shrink-0 ${
            tone === 'hard' ? 'bg-red-500/30' : 'bg-amber-500/30'
          }`}
        >
          {tone === 'hard' ? '⚠️' : '💬'}
        </div>
        <div className="flex-1 space-y-2">
          <p className="text-sm text-white leading-relaxed">{message}</p>
          {tone === 'soft' && (
            <p className="text-[11px] text-white/50">
              Совет: попробуйте другой стиль или загрузите фото с лучшим освещением
            </p>
          )}
        </div>
      </div>
      <PremiumButton
        onClick={onRetry}
        variant="secondary"
        fullWidth
        className="text-sm h-12"
      >
        {buttonText}
      </PremiumButton>
    </motion.div>
  );
};

