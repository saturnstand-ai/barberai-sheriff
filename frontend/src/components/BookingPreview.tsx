import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { apiClient } from '../api/client';
import { getTelegramUser, hapticFeedback, notificationFeedback } from '../utils/telegram';
import { PremiumButton } from './ui/PremiumButton';
import { Wand2, RefreshCw } from 'lucide-react';

interface BookingPreviewProps {
  masterId?: string;
  onPreviewGenerated?: (imageUrl: string) => void;
}

export const BookingPreview: React.FC<BookingPreviewProps> = ({
  masterId,
  onPreviewGenerated,
}) => {
  const [selfie, setSelfie] = useState<File | null>(null);
  const [selfiePreview, setSelfiePreview] = useState<string | null>(null);
  const [reference, setReference] = useState<File | null>(null);
  const [referencePreview, setReferencePreview] = useState<string | null>(null);
  const [customDescription, setCustomDescription] = useState('');
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const user = getTelegramUser();

  const handleSelfieSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      toast.error('Этот файл великоват.\nПожалуйста, выберите фото до 10 МБ.');
      return;
    }

    setSelfie(file);
    const reader = new FileReader();
    reader.onloadend = () => {
      setSelfiePreview(reader.result as string);
    };
    reader.readAsDataURL(file);
    hapticFeedback('light');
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
    reader.onloadend = () => {
      setReferencePreview(reader.result as string);
    };
    reader.readAsDataURL(file);
    hapticFeedback('light');
  };

  const handleGeneratePreview = async () => {
    if (!selfie) {
      toast.error('Загрузите ваше фото');
      return;
    }

    if (!reference && !customDescription.trim()) {
      toast.error('Добавьте референс-фото или опишите причёску');
      return;
    }

    setLoading(true);
    hapticFeedback('medium');

    const loadingToast = toast.loading('Готовим предпросмотр причёски…');

    try {
      const imageUrl = await apiClient.previewHairstyleForBooking({
        selfie,
        reference: reference || undefined,
        custom_description: customDescription.trim() || undefined,
        master_id: masterId,
        user_id: user?.id.toString(),
      });

      setPreviewImage(imageUrl);
      
      if (onPreviewGenerated) {
        onPreviewGenerated(imageUrl);
      }

      toast.dismiss(loadingToast);
      toast.success('Готово! Посмотрите предпросмотр');
      notificationFeedback('success');
    } catch (error: any) {
      console.error('Error generating preview:', error);
      
      toast.dismiss(loadingToast);
      
      let errorMessage = 'Не удалось сгенерировать предпросмотр';
      
      if (error.response?.status === 429) {
        errorMessage = error.response?.data?.detail || 'Слишком много запросов. Подождите немного';
      } else if (error.response?.data?.detail) {
        errorMessage = error.response.data.detail;
      }
      
      toast.error(errorMessage, { duration: 5000 });
      notificationFeedback('error');
    } finally {
      setLoading(false);
    }
  };

  const canGeneratePreview = selfie && (reference || customDescription.trim());

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="card bg-barber-accent/10 border border-barber-accent/30">
        <p className="text-sm text-barber-text">
          <strong className="text-barber-accent">AI-предпросмотр:</strong>
          {' '}Прикрепите своё селфи и фото желаемой причёски, 
          чтобы увидеть как она будет на вас выглядеть
        </p>
        <p className="text-xs text-barber-accent/80 mt-2">
          💎 Мы меняем только причёску, лицо и кожа остаются вашими
        </p>
      </div>

      {/* Selfie Upload */}
      <div>
        <label className="block text-sm font-semibold text-barber-text mb-2">
          Ваше фото (селфи) *
        </label>
        <div className="relative">
          <input
            type="file"
            accept="image/jpeg,image/png"
            onChange={handleSelfieSelect}
            className="hidden"
            id="selfie-upload"
          />
          <label
            htmlFor="selfie-upload"
            className={`
              block w-full p-4 rounded-xl border-2 border-dashed cursor-pointer
              transition-all hover:border-barber-accent/70
              ${selfiePreview 
                ? 'border-barber-accent bg-barber-accent/5' 
                : 'border-barber-accent/30 bg-barber-card'
              }
            `}
          >
            {selfiePreview ? (
              <div className="flex items-center gap-4">
                <img 
                  src={selfiePreview} 
                  alt="Селфи" 
                  className="w-20 h-20 rounded-lg object-cover"
                />
                <div className="flex-1">
                  <p className="text-barber-accent font-semibold mb-1">
                    Селфи загружено ✓
                  </p>
                  <p className="text-xs text-barber-muted">
                    Нажмите, чтобы изменить
                  </p>
                </div>
              </div>
            ) : (
              <div className="text-center py-4">
                <p className="text-barber-text font-semibold mb-1">
                  Загрузить селфи
                </p>
                <p className="text-xs text-barber-muted">
                  JPG или PNG, до 10 МБ
                </p>
              </div>
            )}
          </label>
        </div>
      </div>

      {/* Reference Upload */}
      <div>
        <label className="block text-sm font-semibold text-barber-text mb-2">
          Референс-фото (опционально)
        </label>
        <div className="relative">
          <input
            type="file"
            accept="image/jpeg,image/png"
            onChange={handleReferenceSelect}
            className="hidden"
            id="reference-upload"
          />
          <label
            htmlFor="reference-upload"
            className={`
              block w-full p-4 rounded-xl border-2 border-dashed cursor-pointer
              transition-all hover:border-barber-accent/70
              ${referencePreview 
                ? 'border-barber-accent bg-barber-accent/5' 
                : 'border-barber-accent/30 bg-barber-card'
              }
            `}
          >
            {referencePreview ? (
              <div className="flex items-center gap-4">
                <img 
                  src={referencePreview} 
                  alt="Референс" 
                  className="w-20 h-20 rounded-lg object-cover"
                />
                <div className="flex-1">
                  <p className="text-barber-accent font-semibold mb-1">
                    Референс загружен ✓
                  </p>
                  <p className="text-xs text-barber-muted">
                    Нажмите, чтобы изменить
                  </p>
                </div>
              </div>
            ) : (
              <div className="text-center py-4">
                <p className="text-barber-text font-semibold mb-1">
                  🖼️ Загрузить референс
                </p>
                <p className="text-xs text-barber-muted">
                  Фото с желаемой причёской
                </p>
              </div>
            )}
          </label>
        </div>
      </div>

      {/* Custom Description */}
      <div>
        <label className="block text-sm font-semibold text-barber-text mb-2">
          Или опишите причёску словами (опционально)
        </label>
        <textarea
          value={customDescription}
          onChange={(e) => setCustomDescription(e.target.value)}
          placeholder="Например: сбоку 3 мм, сверху 5 см, лёгкий fade..."
          className="w-full h-24 px-4 py-3 rounded-[18px] bg-white/10 backdrop-blur-[24px] text-white/90 placeholder-white/40 font-normal tracking-[-0.01em] leading-[1.45] shadow-[inset_0_1px_1px_rgba(255,255,255,0.25),_0_12px_30px_rgba(0,0,0,0.35)] outline-none transition-all duration-200 ease-out focus:bg-white/14 resize-none"
        />
      </div>

      {/* Generate Button */}
      {canGeneratePreview && !previewImage && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <PremiumButton
            fullWidth
            onClick={handleGeneratePreview}
            disabled={loading}
            variant="primary"
          >
            {loading ? (
              <>
                <div className="w-5 h-5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                Генерация...
              </>
            ) : (
              <>
                <Wand2 className="w-5 h-5" />
                Сгенерировать AI-предпросмотр
              </>
            )}
          </PremiumButton>
        </motion.div>
      )}

      {/* Preview Result */}
      <AnimatePresence>
        {previewImage && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="card bg-barber-accent/5 border border-barber-accent/30"
          >
            <h4 className="text-lg font-bold text-barber-accent mb-3">
              AI-предпросмотр причёски
            </h4>
            
            <div className="grid grid-cols-2 gap-3 mb-4">
              {/* Before */}
              <div>
                <p className="text-xs text-barber-muted mb-2">До:</p>
                <img 
                  src={selfiePreview!} 
                  alt="До" 
                  className="w-full rounded-lg"
                />
              </div>
              
              {/* After */}
              <div>
                <p className="text-xs text-barber-muted mb-2">После:</p>
                <img 
                  src={previewImage} 
                  alt="После" 
                  className="w-full rounded-lg"
                />
              </div>
            </div>

            <PremiumButton
              fullWidth
              variant="secondary"
              onClick={() => {
                setPreviewImage(null);
                setSelfie(null);
                setSelfiePreview(null);
                setReference(null);
                setReferencePreview(null);
                setCustomDescription('');
              }}
            >
              <RefreshCw className="w-4 h-4" />
              Попробовать ещё раз
            </PremiumButton>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};


