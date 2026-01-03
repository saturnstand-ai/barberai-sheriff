import { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { BookOpen, MessageSquare, Image as ImageIcon } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiClient } from '../api/client';
import {
  getTelegramUser,
  isTelegramWebApp,
  hapticFeedback,
  notificationFeedback,
} from '../utils/telegram';
import type { Style, HairQuizVariant } from '../types';
import { LazyStyleCard } from '../components/LazyStyleCard';
import { PhotoUploader } from '../components/PhotoUploader';
import { ResultComparison } from '../components/ResultComparison';
import { Loader } from '../components/Loader';
import { ErrorBanner } from '../components/ErrorBanner';
import { PrivacyPolicy } from '../components/PrivacyPolicy';
import { HairQuizPage } from './HairQuizPage';
import { ChatInputBar } from '../components/ChatInputBar';
import { BarbershopElements } from '../components/BarbershopElements';
import { HAIRSTYLE_CONFIGS, getHairstyleConfig, QUICK_STYLE_IDS, type HairstyleConfig } from '../config/hairstyles';
import { GlowCard } from '../components/ui/glow-card';
import { TubelightTabs } from '../components/ui/tubelight-tabs';
import { ShinyButton } from '../components/ui/shiny-button';
import { useShouldAnimate } from '../hooks/useLiteMode';
import { measureTTI } from '../utils/perfDebug';

// --- TYPES ---
type StudioStep = 'style' | 'photo' | 'processing' | 'result';
type StyleSource = 'catalog' | 'custom' | 'reference';

// Быстрые пресеты для Sheriff
const QUICK_STYLES = HAIRSTYLE_CONFIGS.filter(h => QUICK_STYLE_IDS.includes(h.id));

// --- COMPONENT ---

interface HairstyleStudioProps {
  initialQuizVariant?: HairQuizVariant | null;
  initialStyleId?: string | null;
  onBack?: () => void;
}

export const HairstyleStudio: React.FC<HairstyleStudioProps> = ({ initialQuizVariant, initialStyleId, onBack }) => {
  // --- STATE ---
  const [step, setStep] = useState<StudioStep>('style');
  const [isLoading, setIsLoading] = useState(false);
  const shouldAnimate = useShouldAnimate();

  // Style Selection State
  const [styleSource, setStyleSource] = useState<StyleSource>('catalog');
  const [styles, setStyles] = useState<Style[]>([]);
  const [stylesLoading, setStylesLoading] = useState(true);

  const [selectedStyleId, setSelectedStyleId] = useState<string | null>(null);
  const [customDescription, setCustomDescription] = useState<string>('');
  const [referenceFile, setReferenceFile] = useState<File | null>(null);
  const [referencePreview, setReferencePreview] = useState<string | null>(null);
  
  // Variant and Wish State
  const [selectedVariant, setSelectedVariant] = useState<string>('');
  const [userWish, setUserWish] = useState<string>('');

  // Photo State
  const [isDualView, setIsDualView] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const [frontPhotoFile, setFrontPhotoFile] = useState<File | null>(null);
  const [frontPhotoPreview, setFrontPhotoPreview] = useState<string | null>(null);
  const [profilePhotoFile, setProfilePhotoFile] = useState<File | null>(null);
  const [profilePhotoPreview, setProfilePhotoPreview] = useState<string | null>(null);

  // Result State
  const [resultImage, setResultImage] = useState<string | null>(null);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [frontResultImage, setFrontResultImage] = useState<string | null>(null);
  const [profileResultImage, setProfileResultImage] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<{ message: string; tone: 'hard' | 'soft' } | null>(null);
  const [generatedImageId, setGeneratedImageId] = useState<string | null>(null);

  // Quiz
  const [showQuiz, setShowQuiz] = useState(false);

  // Privacy Consent - простой чекбокс
  const [privacyChecked, setPrivacyChecked] = useState(false);
  const [showPrivacyPolicy, setShowPrivacyPolicy] = useState(false);

  const user = getTelegramUser();

  // --- EFFECTS ---

  // Функция загрузки стилей (вынесена для retry)
  const loadStyles = async () => {
    setStylesLoading(true);
    try {
      const response = await apiClient.getStyles();
      // Защита: если styles undefined — используем пустой массив
      const rawStyles = response?.styles ?? [];
      console.log('[HairstyleStudio] Loaded styles count:', rawStyles.length);
      
      const validStyles = rawStyles.filter(s => {
        const config = getHairstyleConfig(s.id);
        return config !== undefined && !config.hiddenInCatalog;
      });
      setStyles(validStyles);
    } catch (error) {
      console.error('Failed to load styles:', error);
      toast.error('Не удалось загрузить полный каталог.\nМы покажем базовые варианты.');
      // Fallback к локальным конфигам
      const fallbackStyles: Style[] = HAIRSTYLE_CONFIGS
        .filter(h => !h.hiddenInCatalog)
        .map(h => ({
          id: h.id,
          title: h.title,
          prompt_hint: h.description
        }));
      setStyles(fallbackStyles);
    } finally {
      setStylesLoading(false);
    }
  };

  useEffect(() => {
    loadStyles();
    measureTTI('HairstyleStudio');
  }, []);

  useEffect(() => {
    if (initialQuizVariant) {
      setCustomDescription(initialQuizVariant.image_prompt_en || initialQuizVariant.description);
      setStyleSource('custom');
      setStep('photo');
    }
  }, [initialQuizVariant]);

  // Pre-select style from home page
  useEffect(() => {
    if (initialStyleId) {
      setSelectedStyleId(initialStyleId);
      setStyleSource('catalog');
      // Stay on step 'style' so user sees the CTA button
    }
  }, [initialStyleId]);

  // Reset variant when style changes and set default variant
  useEffect(() => {
    if (selectedStyleId && styles.length > 0) {
      const selectedStyle = styles.find(s => s.id === selectedStyleId);
      const config = selectedStyle ? getHairstyleConfig(selectedStyle.id) : null;
      
      // Robust parsing: support multiple separators (/, |, comma)
      const variationsStr = config?.variations || '';
      const variations = variationsStr
        .split(/[\/\|,]/)  // Split by /, |, or comma
        .map(v => v.trim())
        .filter(Boolean);
      
      if (variations.length > 0) {
        // Set first variant as default
        setSelectedVariant(variations[0]);
      } else {
        // Clear variant if style has no variants
        setSelectedVariant('');
      }
    } else {
      setSelectedVariant('');
    }
  }, [selectedStyleId, styles]);

  // --- HANDLERS ---

  const handleNextStep = () => {
    if (step === 'style') {
      if (styleSource === 'catalog' && !selectedStyleId) {
        toast.error('Пожалуйста, выберите стиль, который хотите примерить.');
        return;
      }
      // customDescription is optional - no validation needed
      if (styleSource === 'reference') {
        if (!referenceFile) {
          toast.error('Добавьте фото стрижки, которую хотите повторить.');
          return;
        }
      }
      setStep('photo');
      hapticFeedback('light');
    }
  };

  const handleBackStep = () => {
    if (step === 'photo') setStep('style');
    if (step === 'result') resetFlow();
    hapticFeedback('light');
  };

  const resetFlow = () => {
    setStep('style');
    setResultImage(null);
    setFrontResultImage(null);
    setProfileResultImage(null);
    setErrorDetails(null);
  };

  // Style Handlers
  const handleStyleSelect = useCallback((id: string) => {
    setSelectedStyleId(id);
    setStyleSource('catalog');
    hapticFeedback('light');
  }, []);

  const handleQuickStyleSelect = useCallback((qs: HairstyleConfig) => {
    setSelectedStyleId(qs.id);
    setStyleSource('catalog');
    hapticFeedback('light');
  }, []);

  const handleReferenceUpload = useCallback((file: File | null) => {
    if (!file) return;
    setReferenceFile(file);
    const reader = new FileReader();
    reader.onloadend = () => setReferencePreview(reader.result as string);
    reader.readAsDataURL(file);
    hapticFeedback('medium');
  }, []);

  // Privacy Consent Handler - просто закрытие модалки
  const handleClosePrivacyPolicy = () => {
    setShowPrivacyPolicy(false);
  };

  // Photo Handlers
  const handlePhotoUpload = useCallback((file: File | null, type: 'single' | 'front' | 'profile') => {
    if (!file) {
        if (type === 'single') {
            setPhotoFile(null);
            setPhotoPreview(null);
            setResultImage(null);
        } else if (type === 'front') {
            setFrontPhotoFile(null);
            setFrontPhotoPreview(null);
            setFrontResultImage(null);
        } else if (type === 'profile') {
            setProfilePhotoFile(null);
            setProfilePhotoPreview(null);
            setProfileResultImage(null);
        }
        return;
    }

    const reader = new FileReader();

    if (type === 'single') {
      setPhotoFile(file);
      reader.onloadend = () => setPhotoPreview(reader.result as string);
    } else if (type === 'front') {
      setFrontPhotoFile(file);
      reader.onloadend = () => setFrontPhotoPreview(reader.result as string);
    } else if (type === 'profile') {
      setProfilePhotoFile(file);
      reader.onloadend = () => setProfilePhotoPreview(reader.result as string);
    }
    reader.readAsDataURL(file);
    hapticFeedback('medium');
  }, []);

  // MAIN ACTION: Try Hairstyle
  const handleTryHairstyle = async () => {
    // Проверка чекбокса согласия - кнопка должна быть disabled, но на всякий случай
    if (!privacyChecked) {
      toast.error('Для продолжения нужно согласие на обработку фото.');
      return;
    }

    if (isDualView) {
      if (!frontPhotoFile || !profilePhotoFile) {
        toast.error('Для лучшего результата нужны оба ракурса (анфас и профиль).');
        return;
      }
    } else {
      if (!photoFile) {
        toast.error('Пожалуйста, добавьте ваше фото.');
        return;
      }
    }

    let finalDescription = customDescription;
    let finalStyleId = selectedStyleId;

    // finalDescription is optional - no validation needed, even for dual-view + reference

    setStep('processing');
    setIsLoading(true);
    setErrorDetails(null);
    hapticFeedback('heavy');

    try {
      if (isDualView) {
        // Для reference mode обязательно должен быть referenceFile
        if (styleSource === 'reference' && !referenceFile) {
          toast.error('Нам нужно фото стрижки-примера, чтобы повторить стиль.');
          setStep('style');
          setIsLoading(false);
          return;
        }
        
        const response = await apiClient.tryHairstyleDual({
          front_photo: frontPhotoFile!,
          profile_photo: profilePhotoFile!,
          style_id: (styleSource === 'catalog') ? (finalStyleId || undefined) : undefined,
          custom_description: (styleSource !== 'reference' && finalDescription.trim()) ? finalDescription.trim() : undefined,
          reference_photo: (styleSource === 'reference' && referenceFile) ? referenceFile : undefined,
          mode: styleSource === 'reference' ? 'reference' : (styleSource === 'catalog' ? 'preset' : 'custom'),
          variant: selectedVariant || undefined,
          wish: userWish.trim() || undefined,
          user_id: user?.id.toString()
        });

        setFrontResultImage(response.front_image_url);
        setProfileResultImage(response.profile_image_url);
      } else {
        const { imageUrl, imageBlob, generatedImageId: imgId } = await apiClient.tryHairstyle({
          photo: photoFile!,
          style_id: (styleSource === 'catalog') ? (finalStyleId || undefined) : undefined,
          custom_description: finalDescription.trim() || undefined,
          reference_photo: (styleSource === 'reference') ? (referenceFile || undefined) : undefined,
          mode: styleSource === 'reference' ? 'reference' : (styleSource === 'catalog' ? 'preset' : 'custom'),
          variant: selectedVariant || undefined,
          wish: userWish.trim() || undefined,
          user_id: user?.id.toString()
        });

        if (!imageUrl || imageUrl.length < 10 || !imageBlob || imageBlob.size === 0) {
          throw new Error('Сервер вернул некорректное изображение');
        }

        setResultImage(imageUrl);
        setResultBlob(imageBlob);
        if (imgId) setGeneratedImageId(imgId);
      }

      setStep('result');
      if (isTelegramWebApp()) notificationFeedback('success');

      saveToHistory({
        thumbnail: isDualView ? frontResultImage : resultImage,
        styleTitle: getStyleTitle(),
        priceFrom: 1500
      });

    } catch (err: unknown) {
      console.error('Try Hairstyle Error:', err);

      const error = err as { detail?: string; message?: string; status?: number; code?: string };
      const status = typeof error?.status === 'number' ? error.status : undefined;
      const code = typeof error?.code === 'string' ? error.code : undefined;
      const msg = (typeof error?.message === 'string' && error.message) || '';

      let displayMsg = '';
      let displayTone: 'hard' | 'soft' = 'soft';

      // Premium error mapping based on HTTP status and error codes
      if (status === 429) {
        // Rate limit / too many requests
        displayMsg = '⏳ Мы уже обрабатываем ваш запрос.\nПожалуйста, подождите 20–30 секунд.';
        displayTone = 'soft';
      } else if (status === 422 || status === 400 || code === 'bad_photo') {
        // Invalid image / face not detected
        displayMsg = '📷 Мы не смогли распознать лицо на фото.\n\nПопробуйте:\n• хорошее освещение\n• лицо прямо\n• без фильтров';
        displayTone = 'soft';
      } else if (isDualView && (!frontPhotoFile || !profilePhotoFile)) {
        // Dual view mode but missing photos
        displayMsg = '📸 Для режима «Два ракурса» нам нужны оба фото.';
        displayTone = 'soft';
      } else if (status === 504 || code === 'timeout' || msg.includes('timeout') || code === 'ECONNABORTED') {
        // Timeout
        displayMsg = '🤖 Серверу нужно больше времени на обработку.\nПопробуйте повторить запрос через минуту.';
        displayTone = 'soft';
      } else if (status === 500 || status === 503 || msg.includes('500')) {
        // Server error / service unavailable
        displayMsg = '🤖 Сейчас высокий спрос на генерации.\nПожалуйста, попробуйте снова через пару минут.';
        displayTone = 'soft';
      } else {
        // Fallback for unknown errors
        displayMsg = '⚠️ Мы не смогли завершить обработку.\nПопробуйте загрузить другое фото или выбрать другой стиль.';
        displayTone = 'soft';
      }

      setErrorDetails({ message: displayMsg, tone: displayTone });
      setStep('result');
      if (isTelegramWebApp()) notificationFeedback('error');

      setIsLoading(false);
    } finally {
      setIsLoading(false);
    }
  };

  const getStyleTitle = () => {
    if (styleSource === 'catalog') {
      if (selectedStyleId) return styles.find(s => s.id === selectedStyleId)?.title || 'Стиль из каталога';
    }
    if (styleSource === 'custom') return 'Кастомный стиль';
    if (styleSource === 'reference') return 'По референсу';
    return 'Стрижка';
  };

  const saveToHistory = (_data: unknown) => {
    // Placeholder
  };

  const handleDownload = async () => {
    const now = new Date();
    const filename = `SheriffAI_${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}.jpg`;
    
    // Import telegram utilities
    const { downloadFile } = await import('../lib/telegram');
    
    hapticFeedback('light');
    
    // Скачиваем через download endpoint (с watermark)
    if (generatedImageId) {
      const downloadUrl = `${window.location.origin}/api/generated/${generatedImageId}/download`;
      try {
        const method = await downloadFile(downloadUrl, filename, generatedImageId);
        
        // Показываем соответствующий toast в зависимости от метода
        if (method === 'telegram') {
          toast.success('Файл отправлен в Telegram');
        } else if (method === 'blob') {
          toast.success('Файл скачан');
        } else if (method === 'share') {
          toast.success('Поделиться');
        } else if (method === 'error') {
          toast.error('Не получилось скачать файл. Попробуйте снова.');
        }
      } catch (error) {
        console.error('Download failed:', error);
        toast.error('Мы не смогли скачать изображение.');
      }
      return;
    }
    
    // Fallback: blob (если нет generatedImageId)
    if (resultBlob) {
      const url = URL.createObjectURL(resultBlob);
      try {
        const method = await downloadFile(url, filename);
        
        // Показываем соответствующий toast
        if (method === 'telegram') {
          toast.success('Файл отправлен в Telegram');
        } else if (method === 'blob') {
          toast.success('Файл скачан');
        } else if (method === 'share') {
          toast.success('Поделиться');
        } else if (method === 'error') {
          toast.error('Не получилось скачать файл. Попробуйте снова.');
        }
      } catch (error) {
        console.error('Download failed:', error);
        toast.error('Мы не смогли скачать изображение.');
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 500);
      }
    } else {
      toast.error('Мы не нашли изображение для скачивания.');
    }
  };

  // --- RENDER ---

  if (showQuiz) {
    return <HairQuizPage onVariantSelect={() => { setShowQuiz(false); }} onBack={() => setShowQuiz(false)} />;
  }

  return (
    <div className="flex flex-col min-h-0 relative" style={{ touchAction: 'pan-y' }}>
      <BarbershopElements />
      
      {/* Background is now global in App.tsx */}

      {/* Stepper Header */}
      <div className="relative z-10 flex flex-col mb-6 px-4 pt-2" style={{ touchAction: 'pan-y' }}>
        <div className="flex items-center justify-between mb-2">
          {onBack && step !== 'result' && (
            <motion.button 
              whileHover={{ x: -2 }}
              whileTap={{ scale: 0.95 }}
              onClick={step === 'style' ? onBack : handleBackStep} 
              className="p-2 -ml-2 text-sheriff-muted hover:text-white transition-colors flex items-center gap-1"
            >
              <span className="text-lg">←</span>
              <span className="text-sm font-medium">Назад</span>
            </motion.button>
          )}
          
          {/* Progress Text - Centered if no back button or handled via flex */}
          <div className={`flex flex-col ${onBack && step !== 'result' ? 'items-end' : 'items-center w-full'}`}>
             <span className="text-xs font-semibold text-sheriff-accent tracking-wide uppercase">
               {step === 'style' && 'Шаг 1 из 3'}
               {step === 'photo' && 'Шаг 2 из 3'}
               {step === 'result' && 'Шаг 3 из 3'}
             </span>
          </div>
        </div>
        
        {/* Calming Explanation */}
        <div className="text-center">
           <p className="text-sm text-white/60 font-medium">
             {step === 'style' && 'Выберите стиль, который хотите примерить'}
             {step === 'photo' && 'Осталось только загрузить фото'}
             {step === 'result' && 'Ваш новый образ готов'}
           </p>
        </div>

        {/* Progress Bar */}
        <div className="flex gap-2 mt-4 justify-center">
          {['style', 'photo', 'result'].map((s, i) => {
            const isActive = step === s || (step === 'processing' && s === 'photo') || (step === 'result' && i < 2);
            const isCurrent = step === s;

            return (
              <motion.div 
                key={s} 
                animate={{
                  backgroundColor: isActive ? '#d4af37' : 'rgba(255,255,255,0.1)',
                  opacity: isActive ? 1 : 0.3,
                  scale: isCurrent ? 1.1 : 1,
                }}
                className="h-1 rounded-full flex-1 max-w-[40px] transition-all duration-300" 
              />
            );
          })}
        </div>
      </div>

      {/* Content Area - убираем вложенный скролл, скролл идёт через главный app-scroll-container */}
      <div className="relative z-10 flex-1 min-h-0 pb-48">
        <AnimatePresence mode="wait">

          {/* STEP 1: STYLE */}
          {step === 'style' && (
            <motion.div 
              key="step-style" 
              initial={shouldAnimate ? { opacity: 0, y: 10 } : { opacity: 0 }} 
              animate={{ opacity: 1, y: 0 }} 
              exit={shouldAnimate ? { opacity: 0, y: -10 } : { opacity: 0 }}
              transition={{ duration: shouldAnimate ? 0.3 : 0.1, ease: "easeOut" }}
              style={{ touchAction: 'pan-y' }}
            >
              {/* Source Tabs */}
              <div className="mb-8 px-4">
                <TubelightTabs
                  items={[
                    { key: 'catalog', name: 'Каталог', icon: BookOpen },
                    { key: 'custom', name: 'Описание', icon: MessageSquare },
                    { key: 'reference', name: 'Референс', icon: ImageIcon },
                  ]}
                  value={styleSource}
                  onChange={(key) => setStyleSource(key as StyleSource)}
                />
              </div>

              {/* CATALOG CONTENT */}
              {styleSource === 'catalog' && (
                <div className="space-y-8 px-4">
                  <div>
                    <div className="flex items-center justify-between mb-4">
                       <h3 className="text-base font-semibold text-white">Популярные стили</h3>
                       <span className="text-xs text-sheriff-accent bg-sheriff-accent/10 px-2 py-1 rounded-full">⭐ Рекомендуем</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {QUICK_STYLES.map((qs) => {
                         const isActive = selectedStyleId === qs.id;
                         return (
                        <motion.button
                          key={qs.id}
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => handleQuickStyleSelect(qs)}
                          className={`px-4 py-3 rounded-xl text-sm font-medium transition-all duration-300 relative overflow-hidden border ${
                            isActive 
                              ? 'bg-[#d4af37]/10 border-[#d4af37]/50 text-[#d4af37] shadow-[0_0_15px_rgba(212,175,55,0.15)]' 
                              : 'bg-[#1A1A1A] border-white/5 text-white/60 hover:border-white/10 hover:text-white'
                          }`}
                        >
                          <span className="relative z-10 flex items-center gap-2">
                            {qs.title}
                          </span>
                        </motion.button>
                         );
                      })}
                    </div>
                  </div>


                  <div>
                    <h3 className="text-sm font-bold text-white mb-3">Все модели</h3>
                    <div className="grid grid-cols-2 gap-3">
                      {stylesLoading ? (
                        [1, 2, 3, 4].map(i => (
                          <div key={i} className="h-48 bg-sheriff-bg-elevated rounded-2xl animate-pulse border border-sheriff-border" />
                        ))
                      ) : styles.length === 0 ? (
                        <div className="col-span-2 text-center py-8 text-sheriff-muted">
                          <p className="mb-3">Стили временно недоступны</p>
                          <ShinyButton
                            onClick={loadStyles}
                            variant="secondary"
                            className="px-4 py-2 text-sm"
                          >
                            Повторить загрузку
                          </ShinyButton>
                        </div>
                      ) : (
                        styles.map(s => {
                          const config = getHairstyleConfig(s.id);
                          if (!config) {
                            console.warn(`[STUDIO] No config found for style ID: ${s.id}`);
                            return null;
                          }
                          // Debug: log previewImage path
                          if (!config.previewImage) {
                            console.warn(`[STUDIO] No previewImage for: ${s.id}`);
                          }
                          return (
                            <LazyStyleCard
                              key={s.id}
                              style={{
                                ...s,
                                title: config.title
                              }}
                              isSelected={selectedStyleId === s.id}
                              onSelect={handleStyleSelect}
                              showImage={true}
                              previewImage={config.previewImage}
                              shortDescription={config.shortDescription}
                              variations={config.variations}
                              length={config.length}
                              vibe={config.vibe}
                              tags={config.tags}
                            />
                          );
                        })
                      )}
                    </div>
                  </div>
                  
                  <div className="h-12" />
                </div>
              )}

              {/* CUSTOM CONTENT */}
              {styleSource === 'custom' && (
                <div className="space-y-4">
                  <ChatInputBar
                    value={customDescription}
                    onChange={setCustomDescription}
                    onSend={handleNextStep}
                    placeholder="Опишите стрижку..."
                    maxRows={6}
                  />

                  <div className="flex flex-wrap gap-2 mt-4">
                    <span className="w-full text-xs text-sheriff-muted uppercase tracking-wider mb-1">Примеры для вдохновения:</span>
                    {[
                      { label: 'Как у Томаса Шелби', prompt: 'стрижка как у Томаса Шелби, короткие виски, текстурный верх' },
                      { label: 'Как у Джейсона Стейтема', prompt: 'стрижка как у Джейсона Стейтема, очень коротко, брутально' },
                      { label: 'Как у Брэда Питта (Fury)', prompt: 'стрижка как у Брэда Питта в фильме Ярость, сликбэк, выбритые виски' },
                      { label: 'Текстурный кроп', prompt: 'текстурный кроп, рваная челка, фейд' }
                    ].map((item) => (
                      <motion.button
                        key={item.label}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => setCustomDescription(item.prompt)}
                        className="px-3 py-2 rounded-xl bg-white/5 border border-sheriff-border text-xs text-sheriff-text-secondary hover:bg-white/10 hover:border-sheriff-accent/30 hover:text-white transition-all text-left"
                      >
                        {item.label}
                      </motion.button>
                    ))}
                  </div>

                  {/* Inline CTA for Custom */}
                  <AnimatePresence>
                    {customDescription.trim().length >= 3 && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 10 }}
                        transition={{ duration: 0.3, ease: "easeOut" }}
                        className="mt-8 mb-8"
                      >
                        <ShinyButton
                          fullWidth
                          onClick={handleNextStep}
                        >
                          Далее: Загрузить фото →
                        </ShinyButton>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="h-12" />
                </div>
              )}

              {/* REFERENCE CONTENT */}
              {styleSource === 'reference' && (
                <div className="space-y-6">
                  <motion.div 
                    whileHover={{ scale: 1.01 }}
                    className="border-2 border-dashed border-sheriff-border rounded-2xl p-6 text-center hover:bg-white/5 hover:border-sheriff-accent/30 transition-all cursor-pointer relative"
                  >
                    <input type="file" accept="image/*" onChange={(e) => handleReferenceUpload(e.target.files?.[0] || null)} className="absolute inset-0 opacity-0 cursor-pointer" />
                    {referencePreview ? (
                      <img src={referencePreview} alt="Ref" className="h-48 w-full object-contain rounded-xl mx-auto" />
                    ) : (
                      <div className="py-8">
                        <div className="text-4xl mb-2">🖼️</div>
                        <p className="text-sm font-medium text-white">Загрузить фото стрижки</p>
                      </div>
                    )}
                  </motion.div>

                  <div className="space-y-2">
                    <ChatInputBar
                      value={customDescription}
                      onChange={setCustomDescription}
                      onSend={handleNextStep}
                      placeholder="Уточнения (опционально)..."
                      maxRows={4}
                    />
                  </div>

                  {/* Inline CTA for Reference */}
                  <AnimatePresence>
                    {referenceFile && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 10 }}
                        transition={{ duration: 0.3, ease: "easeOut" }}
                        className="mt-8 mb-8"
                      >
                        <ShinyButton
                          fullWidth
                          onClick={handleNextStep}
                        >
                          Далее: Загрузить фото →
                        </ShinyButton>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  
                  <div className="h-12" />
                </div>
              )}
            </motion.div>
          )}

          {/* STEP 2: PHOTO */}
          {step === 'photo' && (
            <motion.div 
              key="step-photo" 
              initial={shouldAnimate ? { opacity: 0, x: 20 } : { opacity: 0 }} 
              animate={{ opacity: 1, x: 0 }} 
              exit={shouldAnimate ? { opacity: 0, x: -20 } : { opacity: 0 }}
              transition={{ duration: shouldAnimate ? 0.25 : 0.1, ease: "easeOut" }}
              style={{ touchAction: 'pan-y' }}
            >
              <div className="text-xs text-sheriff-accent uppercase tracking-wider mb-1">Шаг 2</div>
              <h2 className="text-2xl font-semibold text-white mb-1">Загрузите фото</h2>
              <div className="mb-6" />


              <GlowCard glowColor="gold" customSize className="mb-6">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-white">Режим "Два ракурса"</span>
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setIsDualView(!isDualView)}
                    className={`w-12 h-7 rounded-full p-1 transition-colors ${isDualView ? 'bg-sheriff-accent' : 'bg-white/10'}`}
                  >
                    <motion.div 
                      animate={{ x: isDualView ? 20 : 0 }}
                      transition={{ type: "spring", stiffness: 500, damping: 30 }}
                      className="w-5 h-5 rounded-full bg-white shadow-sm" 
                    />
                  </motion.button>
                </div>
              </GlowCard>

              {isDualView ? (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs text-sheriff-muted mb-2 uppercase tracking-wider">Анфас</label>
                    <PhotoUploader preview={frontPhotoPreview} onPhotoSelect={(f) => handlePhotoUpload(f, 'front')} />
                  </div>
                  <div>
                    <label className="block text-xs text-sheriff-muted mb-2 uppercase tracking-wider">Профиль</label>
                    <PhotoUploader preview={profilePhotoPreview} onPhotoSelect={(f) => handlePhotoUpload(f, 'profile')} />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs text-sheriff-muted mb-2 uppercase tracking-wider">Ваше фото</label>
                  <PhotoUploader preview={photoPreview} onPhotoSelect={(f) => handlePhotoUpload(f, 'single')} />
                </div>
              )}

              {/* Variant Selector and Wish Textarea - Show for catalog styles */}
              {selectedStyleId && styleSource === 'catalog' && (() => {
                const selectedStyle = styles.find(s => s.id === selectedStyleId);
                const config = selectedStyle ? getHairstyleConfig(selectedStyle.id) : null;
                
                // Robust parsing: support multiple separators (/, |, comma)
                const variationsStr = config?.variations || '';
                const variations = variationsStr
                  .split(/[\/\|,]/)  // Split by /, |, or comma
                  .map(v => v.trim())
                  .filter(Boolean);
                
                // Show variant selector only if there are 2+ variants
                const hasVariants = variations.length > 1;
                
                return (
                  <div className="mt-6 space-y-4">
                    <GlowCard glowColor="gold" customSize>
                      <div className="space-y-3">
                        <div>
                          <p className="text-xs text-sheriff-muted mb-1">Выбрано:</p>
                          <p className="text-sm font-bold text-white">
                            {config?.title || selectedStyle?.title}
                            {selectedVariant && ` — ${selectedVariant}`}
                          </p>
                        </div>
                        
                        {/* Variant Selector - only show if 2+ variants */}
                        {hasVariants && (
                          <div>
                            <label className="block text-xs text-sheriff-muted mb-2">Вариант стрижки:</label>
                            <div className="flex flex-wrap gap-2">
                              {variations.map((variant) => (
                                <button
                                  key={variant}
                                  onClick={() => {
                                    setSelectedVariant(variant);
                                    hapticFeedback('light');
                                  }}
                                  className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                                    selectedVariant === variant
                                      ? 'bg-sheriff-accent text-black shadow-[0_0_20px_rgba(212,175,55,0.4)]'
                                      : 'bg-white/5 text-white border border-white/10 hover:bg-white/10'
                                  }`}
                                >
                                  {variant}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </GlowCard>
                    
                    {/* Wish Textarea */}
                    <div>
                      <label className="block text-xs text-sheriff-muted mb-2">Пожелания (необязательно):</label>
                      <textarea
                        value={userWish}
                        onChange={(e) => setUserWish(e.target.value.slice(0, 300))}
                        placeholder="Опишите пожелания"
                        maxLength={300}
                        rows={2}
                        className="w-full px-4 py-3 rounded-xl bg-sheriff-bg-elevated border border-sheriff-border text-white text-sm placeholder-sheriff-text-secondary focus:outline-none focus:border-sheriff-accent focus:ring-2 focus:ring-sheriff-accent/20 transition-all resize-none"
                      />
                      <p className="text-[10px] text-sheriff-muted mt-1">
                        {userWish.length}/300 символов
                      </p>
                    </div>
                  </div>
                );
              })()}

              {/* Privacy Consent - Inline */}
              {(isDualView ? (frontPhotoFile && profilePhotoFile) : photoFile) && (
                <div className="mt-8 mb-4">
                  <PrivacyConsent
                    checked={privacyChecked}
                    onChange={setPrivacyChecked}
                    onShowPolicy={() => setShowPrivacyPolicy(true)}
                  />
                </div>
              )}

              {/* Static Inline CTA for Step 2 */}
              {(isDualView ? (frontPhotoFile && profilePhotoFile) : photoFile) && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, ease: "easeOut" }}
                  className="mt-4 mb-8"
                >
                  <ShinyButton
                    fullWidth
                    onClick={handleTryHairstyle}
                    disabled={!privacyChecked || isLoading}
                  >
                    {isLoading ? 'Генерирую...' : '✨ Примерить стрижку'}
                  </ShinyButton>
                </motion.div>
              )}

              <div className="h-12" />
            </motion.div>
          )}

          {/* STEP 3: PROCESSING */}
          {step === 'processing' && (
            <motion.div 
              key="step-processing" 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }}
              transition={{ duration: 0.15 }}
              className="flex flex-col items-center justify-center py-20 text-center"
              style={{ touchAction: 'pan-y' }}
            >
              <Loader styleTitle={getStyleTitle()} />
            </motion.div>
          )}

          {/* STEP 4: RESULT */}
          {step === 'result' && (
            <motion.div 
              key="step-result" 
              initial={shouldAnimate ? { opacity: 0, scale: 0.95 } : { opacity: 0 }} 
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: shouldAnimate ? 0.3 : 0.15 }}
              style={{ touchAction: 'pan-y' }}
            >
              {errorDetails ? (
                <ErrorBanner message={errorDetails.message} tone={errorDetails.tone} onRetry={() => setStep('photo')} />
              ) : (
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-bold text-white">Готово! Вот ваш новый образ 👇</h2>
                    <span className="px-3 py-1 rounded-full bg-sheriff-accent/20 text-sheriff-accent text-xs font-medium border border-sheriff-accent/30">
                      {getStyleTitle()}
                    </span>
                  </div>
                  
                  <GlowCard glowColor="gold" customSize>
                    {(() => {
                      const hasOriginal = isDualView ? !!frontPhotoPreview : !!photoPreview;
                      const hasResult = isDualView ? (!!frontResultImage && !!profileResultImage) : !!resultImage;

                      if (!hasOriginal || !hasResult) {
                        return (
                          <div className="text-center p-8">
                            <p className="text-red-400">Ошибка: не все данные для отображения результата получены.</p>
                            <button onClick={resetFlow} className="mt-4 btn-secondary">Попробовать снова</button>
                          </div>
                        );
                      }

                      return (
                        <ResultComparison
                          originalImage={isDualView ? frontPhotoPreview! : photoPreview!}
                          resultImage={isDualView ? frontResultImage! : resultImage!}
                          frontOriginalImage={frontPhotoPreview!}
                          frontResultImage={frontResultImage!}
                          profileOriginalImage={profilePhotoPreview!}
                          profileResultImage={profileResultImage!}
                          generatedImageId={generatedImageId || undefined}
                          onDownload={handleDownload}
                          onTryAnother={resetFlow}
                        />
                      );
                    })()}
                  </GlowCard>

                  <div className="flex gap-3">
                    <ShinyButton
                      onClick={resetFlow}
                      variant="secondary"
                      className="flex-1"
                    >
                      Ещё раз
                    </ShinyButton>
                    <ShinyButton
                      variant="primary"
                      className="flex-1"
                      onClick={() => {
                        window.dispatchEvent(new CustomEvent('openBooking'));
                      }}
                    >
                      📅 Записаться
                    </ShinyButton>
                  </div>
                </div>
              )}
            </motion.div>
          )}

        </AnimatePresence>
      </div>

      {/* Debug panel for ?debug=1 */}
      {typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('debug') === '1' && (
        <div className="fixed top-2 left-2 z-[9999] bg-black/80 text-[10px] text-green-400 p-2 rounded font-mono max-w-[200px]">
          <div>step: {step}</div>
          <div>styleId: {selectedStyleId || 'null'}</div>
          <div>source: {styleSource}</div>
          <div>canProceed: {String(selectedStyleId || styleSource !== 'catalog' || !!referenceFile)}</div>
          <div>CTA: {step !== 'processing' && step !== 'result' && ((step === 'photo') || (step === 'style' && (selectedStyleId || styleSource !== 'catalog' || referenceFile))) ? 'VISIBLE' : 'HIDDEN'}</div>
        </div>
      )}

      {/* Privacy Policy Modal */}
      {showPrivacyPolicy && (
        <PrivacyPolicy onClose={handleClosePrivacyPolicy} />
      )}

      {/* Catalog CTA - Fixed above bottom tab bar */}
      <AnimatePresence>
        {step === 'style' && styleSource === 'catalog' && selectedStyleId && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="fixed left-0 right-0 z-[60] px-4"
            style={{
              bottom: 'calc(var(--bottom-nav-h, 84px) + env(safe-area-inset-bottom, 0px))',
            }}
          >
            <div className="mx-auto max-w-md w-full pb-3">
              <ShinyButton
                fullWidth
                onClick={handleNextStep}
              >
                Далее: Загрузить фото →
              </ShinyButton>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

// Privacy Consent Component - Premium Separate Block
const PrivacyConsent: React.FC<{
  checked: boolean;
  onChange: (checked: boolean) => void;
  onShowPolicy: () => void;
}> = ({ checked, onChange, onShowPolicy }) => {
  return (
    <div 
      className="mx-4 mb-3 p-4 rounded-xl bg-white/5 border border-white/5 flex items-center gap-3 animate-in slide-in-from-bottom-2 fade-in duration-300"
      onClick={() => onChange(!checked)}
    >
      <div className={`w-5 h-5 rounded flex items-center justify-center transition-colors ${checked ? 'bg-[#d4af37]' : 'bg-white/10 border border-white/20'}`}>
        {checked && <span className="text-black text-xs font-bold">✓</span>}
      </div>
      <div className="text-sm text-white/60 font-medium select-none flex-1">
        Я согласен на обработку{' '}
        <span
          onClick={(e) => {
            e.stopPropagation();
            onShowPolicy();
          }}
          className="text-white/80 hover:text-white underline decoration-white/20 underline-offset-4 transition-colors"
        >
          персональных данных
        </span>
      </div>
    </div>
  );
};


