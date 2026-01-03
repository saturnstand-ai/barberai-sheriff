import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { ShinyButton } from './ui/shiny-button';

interface ReferenceStyleDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (selfie: File, reference: File, description?: string) => void;
}

export const ReferenceStyleDialog: React.FC<ReferenceStyleDialogProps> = ({ isOpen, onClose, onSubmit }) => {
  const [selfie, setSelfie] = useState<File | null>(null);
  const [selfiePreview, setSelfiePreview] = useState<string | null>(null);
  const [reference, setReference] = useState<File | null>(null);
  const [referencePreview, setReferencePreview] = useState<string | null>(null);
  const [description, setDescription] = useState('');

  const handleSelfieSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Этот файл великоват.\nПожалуйста, выберите фото до 10 МБ.');
      return;
    }
    setSelfie(file);
    const reader = new FileReader();
    reader.onloadend = () => setSelfiePreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleReferenceSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Этот файл великоват.\nПожалуйста, выберите фото до 10 МБ.');
      return;
    }
    setReference(file);
    const reader = new FileReader();
    reader.onloadend = () => setReferencePreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleSubmit = () => {
    if (!selfie || !reference) {
      toast.error('Пожалуйста, добавьте оба фото,\nчтобы мы могли совместить стили.');
      return;
    }
    onSubmit(selfie, reference, description.trim() || undefined);
    setSelfie(null); setSelfiePreview(null);
    setReference(null); setReferencePreview(null);
    setDescription('');
    onClose();
  };

  const handleClose = () => {
    setSelfie(null); setSelfiePreview(null);
    setReference(null); setReferencePreview(null);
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
              className="glass-card max-w-lg w-full max-h-[90vh] overflow-y-auto rounded-3xl border-t border-white/20 bg-[#1a1a1a] pointer-events-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-6">
                <div className="mb-6 text-center">
                  <div className="inline-block p-3 rounded-full bg-amber-500/10 mb-3">
                    <span className="text-3xl">📷</span>
                  </div>
                  <h2 className="text-2xl font-bold text-white mb-2">Причёска по фото</h2>
                  <p className="text-white/60 text-sm">Загрузи своё фото и пример желаемой стрижки</p>
                </div>

                <div className="space-y-4 mb-6">
                  {/* Selfie */}
                  <div>
                    <label className="text-xs font-bold text-white/80 uppercase tracking-wider mb-2 block">1. Твоё фото (селфи)</label>
                    <input type="file" accept="image/*" onChange={handleSelfieSelect} className="hidden" id="selfie-upload" />
                    <label htmlFor="selfie-upload" className={`block w-full p-4 rounded-xl border-2 border-dashed cursor-pointer transition-all ${selfiePreview ? 'border-amber-500/50 bg-amber-500/5' : 'border-white/20 hover:border-white/40 hover:bg-white/5'}`}>
                      {selfiePreview ? (
                        <div className="flex items-center gap-4">
                          <img src={selfiePreview} className="w-16 h-16 rounded-lg object-cover" alt="Selfie" loading="lazy" decoding="async" />
                          <div><p className="font-bold text-amber-400 text-sm">Фото загружено</p><p className="text-xs text-white/40">Нажмите, чтобы изменить</p></div>
                        </div>
                      ) : (
                        <div className="text-center py-4"><p className="font-bold text-white text-sm">Загрузить селфи</p></div>
                      )}
                    </label>
                  </div>

                  {/* Reference */}
                  <div>
                    <label className="text-xs font-bold text-white/80 uppercase tracking-wider mb-2 block">2. Фото-референс</label>
                    <input type="file" accept="image/*" onChange={handleReferenceSelect} className="hidden" id="ref-upload" />
                    <label htmlFor="ref-upload" className={`block w-full p-4 rounded-xl border-2 border-dashed cursor-pointer transition-all ${referencePreview ? 'border-amber-500/50 bg-amber-500/5' : 'border-white/20 hover:border-white/40 hover:bg-white/5'}`}>
                      {referencePreview ? (
                        <div className="flex items-center gap-4">
                          <img src={referencePreview} className="w-16 h-16 rounded-lg object-cover" alt="Ref" loading="lazy" decoding="async" />
                          <div><p className="font-bold text-amber-400 text-sm">Референс загружен</p><p className="text-xs text-white/40">Нажмите, чтобы изменить</p></div>
                        </div>
                      ) : (
                        <div className="text-center py-4"><p className="font-bold text-white text-sm">Загрузить пример стрижки</p></div>
                      )}
                    </label>
                  </div>

                  {/* Description */}
                  <div>
                    <label className="text-xs font-bold text-white/80 uppercase tracking-wider mb-2 block">3. Уточнения (опционально)</label>
                    <textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Например: длину как на фото, но с более плавным переходом..."
                      className="w-full h-20 px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-white/30 focus:border-amber-500 focus:outline-none resize-none transition-all"
                    />
                  </div>
                </div>

                <div className="flex gap-3">
                  <ShinyButton onClick={handleClose} variant="secondary" className="flex-1">
                    Отмена
                  </ShinyButton>
                  <ShinyButton 
                    onClick={handleSubmit} 
                    disabled={!selfie || !reference} 
                    className="flex-1"
                    variant="primary"
                  >
                    Примерить
                  </ShinyButton>
                </div>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
};

