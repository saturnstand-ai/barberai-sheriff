import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { BookOpen, MessageSquare, Image as ImageIcon } from 'lucide-react';
import toast from 'react-hot-toast';
import { apiClient } from '../api/client';
import {
  isTelegramWebApp,
  hapticFeedback,
  getTelegramUser
} from '../utils/telegram';
import type { Style, HairQuizVariant } from '../types';
import { LazyStyleCard } from '../components/LazyStyleCard';
import { PhotoUploader } from '../components/PhotoUploader';
import { ResultComparison } from '../components/ResultComparison';
import { Loader } from '../components/Loader';
import { ErrorBanner } from '../components/ErrorBanner';
import { PrivacyPolicy } from '../components/PrivacyPolicy';
import { HairQuizPage } from './HairQuizPage';
import { AiChatInput } from '../components/ui/AiChatInput';
import { BarbershopElements } from '../components/BarbershopElements';
import { HAIRSTYLE_CONFIGS, getHairstyleConfig, QUICK_STYLE_IDS, type HairstyleConfig } from '../config/hairstyles';
import { GlowCard } from '../components/ui/glow-card';
import { TubelightTabs } from '../components/ui/tubelight-tabs';
import { PremiumButton } from '../components/ui/PremiumButton';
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
  // resultBlob removed - no longer needed with auto-send to Telegram
  const [frontResultImage, setFrontResultImage] = useState<string | null>(null);
  const [profileResultImage, setProfileResultImage] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<{ message: string; tone: 'hard' | 'soft' } | null>(null);
  const [generatedImageId, setGeneratedImageId] = useState<string | null>(null);

  // Quiz
  const [showQuiz, setShowQuiz] = useState(false);

  // Privacy Consent - простой чекбокс
  const [privacyChecked, setPrivacyChecked] = useState(false);
  const [showPrivacyPolicy, setShowPrivacyPolicy] = useState(false);

  // const user = getTelegramUser();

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

  // Cleanup effect removed - base64 data URLs don't need cleanup

  // --- HANDLERS ---

  const handleNextStep = () => {
    if (step === 'style') {
      if (styleSource === 'catalog' && !selectedStyleId) {
        toast.error('Пожалуйста, выберите стиль, который хотите примерить.');
        return;
      }
      // customDescription is optional - no validation needed
      // TEMP: allow reference flow to proceed without referenceFile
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
    if (!file) {
      setReferenceFile(null);
      setReferencePreview(null);
      return;
    }

    setReferenceFile(file);
    
    // Use FileReader for stable preview (fixes Android WebView black screen)
    const reader = new FileReader();
    reader.onloadend = () => {
      setReferencePreview(reader.result as string);
    };
    reader.readAsDataURL(file);
    
    hapticFeedback('medium');
  }, []);

  // Privacy Consent Handler - просто закрытие модалки
  const handleClosePrivacyPolicy = () => {
    setShowPrivacyPolicy(false);
  };

  // Photo Handlers
  const handlePhotoUpload = useCallback(async (file: File | null, type: 'single' | 'front' | 'profile', _fromCamera: boolean = false) => {
    console.log('[HairstyleStudio] 🎯 handlePhotoUpload called', {
      file: file,
      fileName: file?.name,
      fileType: file?.type,
      fileSize: file?.size,
      type: type,
      hasFile: !!file
    });

    if (!file) {
      console.log('[HairstyleStudio] ❌ No file - clearing state');
      // Cleanup based on type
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

    // Use FileReader for stable preview (fixes Android WebView black screen)
    // iOS mirroring is now fixed on backend, no need to flip here
    console.log('[HairstyleStudio] ✅ Creating preview for file:', file.name);
    const reader = new FileReader();
    reader.onloadend = () => {
      const previewUrl = reader.result as string;
      console.log('[HairstyleStudio] ✅ Preview created (base64), length:', previewUrl?.length);

      if (type === 'single') {
        console.log('[HairstyleStudio] 📸 Setting photoFile and photoPreview');
        setPhotoFile(file);
        setPhotoPreview(previewUrl);
      } else if (type === 'front') {
        console.log('[HairstyleStudio] 📸 Setting frontPhotoFile and frontPhotoPreview');
        setFrontPhotoFile(file);
        setFrontPhotoPreview(previewUrl);
      } else if (type === 'profile') {
        console.log('[HairstyleStudio] 📸 Setting profilePhotoFile and profilePhotoPreview');
        setProfilePhotoFile(file);
        setProfilePhotoPreview(previewUrl);
      }
    };
    reader.onerror = (error) => {
      console.error('[HairstyleStudio] ❌ FileReader error:', error);
    };
    reader.readAsDataURL(file);

    hapticFeedback('medium');
  }, []);

  // MAIN ACTION: Try Hairstyle
  const handleTryHairstyle = async () => {
    // Проверка чекбокса согласия
    if (!privacyChecked) {
      toast.error('Для продолжения нужно согласие на обработку фото.');
      return;
    }

    // Проверка наличия фото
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

    setStep('processing');
    setIsLoading(true);
    setErrorDetails(null);
    hapticFeedback('heavy');

    try {
      // Получаем Telegram user ID для сохранения изображения
      const telegramUser = getTelegramUser();
      const userId = telegramUser?.id ? String(telegramUser.id) : undefined;
      
      console.log('[HairstyleStudio] Telegram user ID:', userId);

      if (isDualView) {
        // Для reference mode обязательно должен быть referenceFile
        if (styleSource === 'reference' && !referenceFile) {
          toast.error('Нам нужно фото стрижки-примера, чтобы повторить стиль.');
          setStep('style');
          setIsLoading(false);
          return;
        }
        
        // ❗️ПРЯМАЯ ОТПРАВКА - никакой обработки файлов
        const response = await apiClient.tryHairstyleDual({
          front_photo: frontPhotoFile!,
          profile_photo: profilePhotoFile!,
          style_id: (styleSource === 'catalog') ? (finalStyleId || undefined) : undefined,
          custom_description: (styleSource !== 'reference' && finalDescription.trim()) ? finalDescription.trim() : undefined,
          reference_photo: (styleSource === 'reference' && referenceFile) ? referenceFile : undefined,
          mode: styleSource === 'reference' ? 'reference' : (styleSource === 'catalog' ? 'preset' : 'custom'),
          variant: selectedVariant || undefined,
          wish: userWish.trim() || undefined,
          user_id: userId
        });

        setFrontResultImage(response.front_image_url);
        setProfileResultImage(response.profile_image_url);
        
        if (response.generated_image_id) {
          setGeneratedImageId(response.generated_image_id);
        }
      } else {
        // ❗️ПРЯМАЯ ОТПРАВКА - никакой обработки файлов
        const { imageUrl, imageBlob, generatedImageId: imgId } = await apiClient.tryHairstyle({
          photo: photoFile!,
          style_id: (styleSource === 'catalog') ? (finalStyleId || undefined) : undefined,
          custom_description: finalDescription.trim() || undefined,
          reference_photo: (styleSource === 'reference') ? (referenceFile || undefined) : undefined,
          mode: styleSource === 'reference' ? 'reference' : (styleSource === 'catalog' ? 'preset' : 'custom'),
          variant: selectedVariant || undefined,
          wish: userWish.trim() || undefined,
          user_id: userId
        });

        if (!imageUrl || imageUrl.length < 10 || !imageBlob || imageBlob.size === 0) {
          throw new Error('Сервер вернул некорректное изображение');
        }

        setResultImage(imageUrl);
        if (imgId) {
          setGeneratedImageId(imgId);
        }
      }

      setStep('result');
      if (isTelegramWebApp()) hapticFeedback('heavy');

    } catch (err: unknown) {
      console.error('Try Hairstyle Error:', err);

      const error = err as { detail?: string; message?: string; status?: number; code?: string };
      const status = typeof error?.status === 'number' ? error.status : undefined;
      const code = typeof error?.code === 'string' ? error.code : undefined;
      const msg = (typeof error?.message === 'string' && error.message) || '';

      let displayMsg = '';
      let displayTone: 'hard' | 'soft' = 'soft';

      if (status === 429) {
        displayMsg = '⏳ Мы уже обрабатываем ваш запрос.\nПожалуйста, подождите 20–30 секунд.';
        displayTone = 'soft';
      } else if (status === 422 || status === 400 || code === 'bad_photo') {
        displayMsg = '📷 Мы не смогли распознать лицо на фото.\n\nПопробуйте:\n• хорошее освещение\n• лицо прямо\n• без фильтров';
        displayTone = 'soft';
      } else if (status === 504 || code === 'timeout' || msg.includes('timeout') || code === 'ECONNABORTED') {
        displayMsg = '🤖 Серверу нужно больше времени на обработку.\nПопробуйте повторить запрос через минуту.';
        displayTone = 'soft';
      } else if (status === 500 || status === 503 || msg.includes('500')) {
        displayMsg = '🤖 Сейчас высокий спрос на генерации.\nПожалуйста, попробуйте снова через пару минут.';
        displayTone = 'soft';
      } else {
        displayMsg = '⚠️ Мы не смогли завершить обработку.\nПопробуйте загрузить другое фото или выбрать другой стиль.';
        displayTone = 'soft';
      }

      setErrorDetails({ message: displayMsg, tone: displayTone });
      setStep('result');
      if (isTelegramWebApp()) hapticFeedback('medium');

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

  // const saveToHistory = (_data: unknown) => {
  //   // Placeholder
  // };

  const handleDownload = async () => {
    // Автоматическая отправка фото в чат с ботом (БЕЗ download button)
    const { sendPhotoToTelegramChat } = await import('../utils/telegram');
    
    hapticFeedback('light');
    
    // Отправляем через backend API в чат с ботом
    if (generatedImageId) {
      try {
        const result = await sendPhotoToTelegramChat(generatedImageId);
        
        if (result === 'success') {
          toast.success('Фото отправлено в чат с ботом! 💈');
        } else if (result === 'no_auth') {
          toast.error('Откройте приложение через Telegram', {
            duration: 4000,
            icon: '⚠️',
          });
        } else if (result === 'forbidden') {
          toast.error('Подпишитесь на канал Sheriff Barber для отправки фото', {
            duration: 4000,
            icon: '🔒',
          });
        } else {
          toast.error('Не удалось отправить фото. Попробуйте снова.');
        }
      } catch (error) {
        console.error('Send to Telegram failed:', error);
        toast.error('Ошибка при отправке в Telegram.');
      }
      return;
    }
    
    toast.error('Не удалось получить ID изображения.');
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
             <span className="text-xs font-medium text-white/50 tracking-wide uppercase">
               {step === 'style' && 'Шаг 1'}
               {step === 'photo' && 'Шаг 2'}
               {step === 'result' && 'Готово'}
             </span>
          </div>
        </div>
        
        {/* Calming Explanation */}
        <div className="text-center">
           <p className="text-sm text-white/60 font-medium">
             {step === 'style' && 'Выберите стиль'}
             {step === 'photo' && 'Добавьте фото'}
             {step === 'result' && 'Новый образ'}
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
                <div className="space-y-10 px-4">
                  <div>
                    <h3 className="text-base font-semibold text-white/90 tracking-tight mb-5">Популярные стили</h3>
                    <div className="flex flex-wrap gap-2.5">
                      {QUICK_STYLES.map((qs) => {
                         const isActive = selectedStyleId === qs.id;
                         return (
                        <motion.button
                          key={qs.id}
                          whileHover={{}}
                          whileTap={{ scale: 0.975, transition: { duration: 0.32, ease: [0.25, 0.1, 0.25, 1] } }}
                          onClick={() => handleQuickStyleSelect(qs)}
                          className="relative px-3.5 py-2 rounded-full text-[11.5px] font-medium transition-all duration-300 select-none overflow-hidden"
                          style={{
                            color: isActive ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.75)',
                            background: isActive 
                              ? 'linear-gradient(145deg, #1a1a1a 0%, #0e0e0e 100%)'
                              : 'linear-gradient(145deg, #0e0e0e 0%, #0a0a0a 100%)',
                            border: `1px solid ${isActive ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.06)'}`,
                            boxShadow: isActive
                              ? `
                                inset 0 1px 0 rgba(255,255,255,0.1),
                                inset 0 -3px 12px rgba(0,0,0,0.5),
                                0 6px 18px rgba(0,0,0,0.4),
                                0 0 20px rgba(201,162,77,0.08)
                              `
                              : `
                                inset 0 1px 0 rgba(255,255,255,0.06),
                                inset 0 -2px 10px rgba(0,0,0,0.45),
                                0 4px 14px rgba(0,0,0,0.35)
                              `,
                            textShadow: isActive ? '0 1px 2px rgba(0,0,0,0.4)' : '0 1px 1px rgba(0,0,0,0.3)',
                          }}
                        >
                          {isActive && (
                            <div className="absolute inset-0 rounded-xl pointer-events-none"
                              style={{
                                background: 'radial-gradient(circle at 50% 18%, rgba(255,255,255,0.08) 0%, transparent 60%)',
                              }}
                            />
                          )}
                          <div className="absolute inset-x-1 top-0 h-px bg-gradient-to-r from-transparent via-white/12 to-transparent" />
                          <span className="relative z-10">
                            {qs.title}
                          </span>
                        </motion.button>
                         );
                      })}
                    </div>
                  </div>


                  <div>
                    <h3 className="text-base font-bold text-white mb-4">Каталог</h3>
                    <div className="grid grid-cols-2 gap-4">
                      {stylesLoading ? (
                        [1, 2, 3, 4].map(i => (
                          <div key={i} className="h-48 bg-sheriff-bg-elevated rounded-2xl animate-pulse border border-sheriff-border" />
                        ))
                      ) : styles.length === 0 ? (
                        <div className="col-span-2 text-center py-8 text-sheriff-muted">
                          <p className="mb-3">Стили временно недоступны</p>
                          <PremiumButton
                            onClick={loadStyles}
                            variant="secondary"
                            className="px-4 py-2 text-sm"
                          >
                            Повторить загрузку
                          </PremiumButton>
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
                  <AiChatInput
                    value={customDescription}
                    onValueChange={setCustomDescription}
                    onSend={(msg: string) => {
                      setCustomDescription(msg);
                      if (msg.trim().length >= 3) {
                        handleNextStep();
                      }
                    }}
                    placeholder="Опишите стрижку..."
                    allowImageAttach={false}
                  />

                  <div className="flex flex-wrap gap-2 mt-4">
                    <span className="w-full text-xs text-sheriff-muted uppercase tracking-wider mb-1">Примеры для вдохновения:</span>
                    {[
                      { label: 'Как у Хабиба Нурмагомедова', prompt: 'стрижка как у Хабиба Нурмагомедова, natural short fade, коротко, просто, брутально' },
                      { label: 'Как у Томаса Шелби', prompt: 'стрижка как у Томаса Шелби, короткие виски, текстурный верх' },
                      { label: 'Как у Джейсона Стейтема', prompt: 'стрижка как у Джейсона Стейтема, очень коротко, брутально' }
                    ].map((item) => {
                      const isActive = customDescription === item.prompt;
                      return (
                      <motion.button
                        key={item.label}
                        whileHover={{ scale: 1.01 }}
                        whileTap={{ 
                          scale: 0.98,
                          transition: { duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }
                        }}
                        onClick={() => {
                          setCustomDescription(item.prompt);
                          if (isTelegramWebApp()) {
                            hapticFeedback('light');
                          }
                        }}
                        className="px-3 py-2 rounded-xl text-xs text-left transition-all duration-200"
                        style={{
                          background: isActive
                            ? 'linear-gradient(145deg, #1a1a1a 0%, #0e0e0e 100%)'
                            : 'linear-gradient(145deg, #0e0e0e 0%, #0a0a0a 100%)',
                          color: isActive ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.75)',
                          border: isActive 
                            ? '1px solid rgba(255, 255, 255, 0.12)' 
                            : '1px solid rgba(255, 255, 255, 0.06)',
                          boxShadow: isActive
                            ? 'inset 0 1px 0 rgba(255,255,255,0.1), inset 0 -3px 12px rgba(0,0,0,0.5), 0 6px 18px rgba(0,0,0,0.4)'
                            : 'inset 0 1px 0 rgba(255,255,255,0.06), inset 0 -2px 10px rgba(0,0,0,0.45), 0 4px 14px rgba(0,0,0,0.35)',
                          textShadow: isActive ? '0 1px 2px rgba(0,0,0,0.4)' : '0 1px 1px rgba(0,0,0,0.3)',
                        }}
                      >
                        {item.label}
                      </motion.button>
                      );
                    })}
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
                        <PremiumButton
                          fullWidth
                          onClick={handleNextStep}
                        >
                          Далее: Загрузить фото →
                        </PremiumButton>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="h-12" />
                </div>
              )}

              {/* REFERENCE CONTENT */}
              {styleSource === 'reference' && (
                <div className="space-y-6">
                  <div className="photo-uploader">
                    <PhotoUploader
                      preview={referencePreview}
                      onPhotoSelect={handleReferenceUpload}
                      title="Фото стрижки"
                      subtitle="JPG или PNG, до 10 МБ"
                    />
                  </div>
                  <div className="space-y-2">
                    <AiChatInput
                      onSend={(msg: string) => {
                        setCustomDescription(msg);
                        if (referencePreview || msg.trim().length >= 3) {
                          handleNextStep();
                        }
                      }}
                      placeholder="Уточнения (опционально)..."
                      allowImageAttach={false}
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
                        <PremiumButton
                          fullWidth
                          onClick={handleNextStep}
                        >
                          Далее: Загрузить фото →
                        </PremiumButton>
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
              <div className="text-xs text-white/50 uppercase tracking-wider mb-1">Шаг 2</div>
              <h2 className="text-2xl font-semibold text-white mb-1">Ваше фото</h2>
              <div className="mb-6" />


              <GlowCard glowColor="gold" customSize className="mb-6">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-white">Два ракурса</span>
                  <motion.button
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setIsDualView(!isDualView)}
                    transition={{ duration: 0.28, ease: [0.25, 0.1, 0.25, 1] }}
                    className="w-[52px] h-[31px] rounded-full relative"
                    style={{
                      background: isDualView 
                        ? 'linear-gradient(145deg, #D4AF37 0%, #B8962F 100%)'
                        : 'linear-gradient(145deg, #0B0B0D 0%, #141416 100%)',
                      boxShadow: isDualView 
                        ? 'inset 0 1.5px 0 rgba(212,175,55,0.15), inset 0 -3px 12px rgba(0,0,0,0.55), 0 6px 16px rgba(0,0,0,0.4)'
                        : 'inset 0 1.5px 0 rgba(255,255,255,0.06), inset 0 -3px 12px rgba(0,0,0,0.6), 0 6px 16px rgba(0,0,0,0.4)',
                      border: `1px solid ${isDualView ? 'rgba(212,175,55,0.25)' : 'rgba(255,255,255,0.05)'}`,
                      transition: 'all 380ms cubic-bezier(0.25, 0.1, 0.25, 1)',
                    }}
                  >
                    <motion.div 
                      animate={{ x: isDualView ? 23 : 2 }}
                      transition={{ 
                        duration: 0.42, 
                        ease: [0.25, 0.1, 0.25, 1],
                        type: "spring",
                        stiffness: 180,
                        damping: 22
                      }}
                      className="absolute top-[2px] w-[27px] h-[27px] rounded-full"
                      style={{
                        background: 'linear-gradient(145deg, #e8e8e8 0%, #d4d4d4 100%)',
                        boxShadow: '0 3px 10px rgba(0,0,0,0.4), inset 0 1.5px 0 rgba(255,255,255,0.5), inset 0 -1.5px 3px rgba(0,0,0,0.15)'
                      }}
                    />
                  </motion.button>
                </div>
              </GlowCard>

              {isDualView ? (
                <div className="space-y-4">
                  <div className="photo-uploader">
                    <label className="block text-xs text-sheriff-muted mb-2 uppercase tracking-wider">Анфас</label>
                    <PhotoUploader 
                      preview={frontPhotoPreview} 
                      onPhotoSelect={(f: File | null, fromCamera?: boolean) => handlePhotoUpload(f, 'front', fromCamera || false)} 
                    />
                  </div>
                  <div className="photo-uploader">
                    <label className="block text-xs text-sheriff-muted mb-2 uppercase tracking-wider">Профиль</label>
                    <PhotoUploader 
                      preview={profilePhotoPreview} 
                      onPhotoSelect={(f: File | null, fromCamera?: boolean) => handlePhotoUpload(f, 'profile', fromCamera || false)} 
                    />
                  </div>
                </div>
              ) : (
                <div className="photo-uploader">
                  <label className="block text-xs text-sheriff-muted mb-2 uppercase tracking-wider">Ваше фото</label>
                  <PhotoUploader 
                    preview={photoPreview} 
                    onPhotoSelect={(f: File | null, fromCamera?: boolean) => handlePhotoUpload(f, 'single', fromCamera || false)} 
                  />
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
                            <div className="relative flex items-center gap-1 p-1 rounded-2xl" style={{
                              background: 'linear-gradient(150deg, #0a0a0d 0%, #0e0e11 100%)',
                              border: '1px solid rgba(255, 255, 255, 0.08)',
                              boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.04), inset 0 -2px 8px rgba(0, 0, 0, 0.6), 0 8px 20px rgba(0, 0, 0, 0.5)'
                            }}>
                              {variations.map((variant) => {
                                const isActive = selectedVariant === variant;
                                return (
                                  <button
                                    key={variant}
                                    onClick={() => {
                                      setSelectedVariant(variant);
                                      hapticFeedback('light');
                                    }}
                                    className="relative flex-1 flex items-center justify-center py-2 px-3 rounded-xl transition-all duration-200 outline-none select-none"
                                    style={{
                                      color: isActive ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.55)',
                                      zIndex: isActive ? 2 : 1
                                    }}
                                  >
                                    {isActive && (
                                      <motion.div
                                        layoutId="variant-highlight"
                                        className="absolute inset-0 rounded-xl"
                                        transition={{
                                          duration: 0.28,
                                          ease: [0.25, 0.1, 0.25, 1]
                                        }}
                                        style={{
                                          background: 'linear-gradient(180deg, rgba(255, 255, 255, 0.05) 0%, rgba(255, 255, 255, 0.01) 100%)',
                                          border: '1px solid rgba(255, 255, 255, 0.08)',
                                          boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.08), inset 0 -2px 8px rgba(0, 0, 0, 0.45), 0 8px 18px rgba(0, 0, 0, 0.35)'
                                        }}
                                      />
                                    )}
                                    <span className="relative z-10 text-xs font-medium" style={{
                                      textShadow: isActive ? '0 1px 2px rgba(0,0,0,0.35)' : '0 1px 1px rgba(0,0,0,0.25)'
                                    }}>
                                      {variant}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    </GlowCard>
                    
                    {/* Wish Textarea - Apple/Vision Pro Style */}
                    <div>
                      <label className="block text-xs text-sheriff-muted mb-2">Пожелания (необязательно):</label>
                      <textarea
                        value={userWish}
                        onChange={(e) => setUserWish(e.target.value.slice(0, 300))}
                        placeholder="Опишите пожелания"
                        maxLength={300}
                        rows={2}
                        className="w-full min-h-[96px] px-4 py-3 rounded-[18px] bg-white/10 backdrop-blur-[24px] text-white/90 placeholder-white/40 font-normal tracking-[-0.01em] leading-[1.45] shadow-[inset_0_1px_1px_rgba(255,255,255,0.25),_0_12px_30px_rgba(0,0,0,0.35)] outline-none transition-all duration-200 ease-out focus:bg-white/14 resize-none"
                      />
                      <p className="text-[10px] text-sheriff-muted mt-1.5">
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
                  <PremiumButton
                    fullWidth
                    onClick={handleTryHairstyle}
                    disabled={!privacyChecked || isLoading}
                  >
                    {isLoading ? 'Генерирую...' : 'Примерить стрижку'}
                  </PremiumButton>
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
                <div className="space-y-5 px-4">
                  {/* Header - Typography Only */}
                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, ease: [0.25, 0.1, 0.25, 1] }}
                    className="space-y-4 mb-5"
                  >
                    <h2 
                      className="text-[24px] leading-[1.15]"
                      style={{
                        fontWeight: 400,
                        letterSpacing: '-0.02em',
                        color: 'rgba(255, 255, 255, 0.95)'
                      }}
                    >
                      Ваш новый образ
                    </h2>
                    
                    {/* Style Badge - ONLY 3D Element */}
                    <motion.div
                      initial={{ opacity: 0, scale: 0.94 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.3, ease: [0.25, 0.1, 0.25, 1], delay: 0.1 }}
                      className="inline-flex"
                    >
                      <span 
                        className="inline-flex items-center px-4 py-2 rounded-[20px]"
                        style={{
                          background: 'linear-gradient(145deg, rgba(10,10,10,0.95) 0%, rgba(25,25,25,0.9) 100%)',
                          backdropFilter: 'blur(20px)',
                          WebkitBackdropFilter: 'blur(20px)',
                          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06), 0 4px 16px rgba(0,0,0,0.4)',
                          border: 'none',
                          fontSize: '16px',
                          fontWeight: 500,
                          letterSpacing: '0.01em',
                          color: 'rgba(255, 255, 255, 0.85)'
                        }}
                      >
                        {getStyleTitle()}
                      </span>
                    </motion.div>
                  </motion.div>
                  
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
                    <PremiumButton
                      onClick={resetFlow}
                      variant="secondary"
                      className="flex-1"
                    >
                      Ещё раз
                    </PremiumButton>
                    <PremiumButton
                      variant="primary"
                      className="flex-1"
                      onClick={() => {
                        window.dispatchEvent(new CustomEvent('openBooking'));
                      }}
                    >
                      📅 Записаться
                    </PremiumButton>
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
              <PremiumButton
                fullWidth
                onClick={handleNextStep}
              >
                Далее: Загрузить фото →
              </PremiumButton>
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
      className="mx-4 mb-3 p-4 rounded-xl flex items-center gap-3 animate-in slide-in-from-bottom-2 fade-in duration-300"
      onClick={() => onChange(!checked)}
      style={{
        background: 'linear-gradient(145deg, #0b0b0d 0%, #070708 100%)',
        border: '1px solid rgba(255, 255, 255, 0.05)',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06), inset 0 -3px 10px rgba(0,0,0,0.55), 0 8px 18px rgba(0,0,0,0.35)',
      }}
    >
      <div 
        className="w-5 h-5 rounded flex items-center justify-center transition-all"
        style={{
          background: checked 
            ? 'linear-gradient(145deg, #D4AF37 0%, #B8962F 100%)'
            : 'linear-gradient(145deg, #0c0c0f 0%, #09090b 100%)',
          border: checked ? '1px solid rgba(212,175,55,0.35)' : '1px solid rgba(255,255,255,0.08)',
          boxShadow: checked
            ? 'inset 0 1px 0 rgba(255,255,255,0.08), inset 0 -2px 6px rgba(0,0,0,0.45), 0 2px 8px rgba(0,0,0,0.35)'
            : 'inset 0 1px 0 rgba(255,255,255,0.05), inset 0 -2px 6px rgba(0,0,0,0.45), 0 2px 8px rgba(0,0,0,0.3)',
          transform: checked ? 'scale(1)' : 'scale(0.98)',
          transition: 'all 220ms cubic-bezier(0.25, 0.1, 0.25, 1)',
        }}
      >
        {checked && <span className="text-[#0b0b0d] text-xs font-bold">✓</span>}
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


