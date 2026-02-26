import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { PremiumButton } from './ui/PremiumButton';

interface CustomStyleDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (description: string) => void;
}

export const CustomStyleDialog: React.FC<CustomStyleDialogProps> = ({ isOpen, onClose, onSubmit }) => {
  const [description, setDescription] = useState('');

  const handleSubmit = () => {
    if (description.trim()) {
      onSubmit(description.trim());
      setDescription('');
      onClose();
    }
  };

  const handleClose = () => {
    setDescription('');
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="fixed inset-0 bg-black/80 backdrop-blur-md z-40"
          />

          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="glass-card max-w-lg w-full max-h-[80vh] overflow-y-auto rounded-3xl border-t border-white/20 bg-[#1a1a1a] pointer-events-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-6">
                <div className="mb-6 text-center">
                  <div className="inline-block p-3 rounded-full bg-amber-500/10 mb-3">
                    <span className="text-3xl">✏️</span>
                  </div>
                  <h2 className="text-2xl font-bold text-white mb-2">Опиши причёску</h2>
                  <p className="text-white/60 text-sm">Детально расскажи, какую стрижку хочешь</p>
                </div>

                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Например: сбоку 3 мм, сверху 5 см, лёгкий fade..."
                  className="w-full h-32 px-4 py-3 rounded-[18px] bg-white/10 backdrop-blur-[24px] text-white/90 placeholder-white/40 font-normal tracking-[-0.01em] leading-[1.45] shadow-[inset_0_1px_1px_rgba(255,255,255,0.25),_0_12px_30px_rgba(0,0,0,0.35)] outline-none transition-all duration-200 ease-out focus:bg-white/14 resize-none"
                  maxLength={500}
                />

                <div className="p-4 rounded-xl bg-amber-500/5 border border-amber-500/20 mb-6">
                  <p className="text-xs font-bold text-amber-400 mb-2 uppercase tracking-wide">Советы барбера:</p>
                  <ul className="text-xs text-white/70 space-y-1.5">
                    <li className="flex items-center gap-2"><span className="w-1 h-1 rounded-full bg-amber-500"/>Укажите длину (например, "3 мм", "5 см")</li>
                    <li className="flex items-center gap-2"><span className="w-1 h-1 rounded-full bg-amber-500"/>Опишите переходы (fade, резкий, плавный)</li>
                    <li className="flex items-center gap-2"><span className="w-1 h-1 rounded-full bg-amber-500"/>Упомяните детали (чёлка, пробор, виски)</li>
                  </ul>
                </div>

                <div className="flex gap-3">
                  <PremiumButton onClick={handleClose} variant="secondary" className="flex-1">Отмена</PremiumButton>
                  <PremiumButton onClick={handleSubmit} disabled={!description.trim()} variant="primary" className="flex-1">Продолжить</PremiumButton>
                </div>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
};

