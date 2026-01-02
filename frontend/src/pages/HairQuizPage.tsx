import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { apiClient } from '../api/client';
import { hapticFeedback, notificationFeedback, isTelegramWebApp } from '../utils/telegram';
import type { HairQuizAnswers, HairQuizVariant } from '../types';
import { Loader } from '../components/Loader';
import { GlowCard } from '../components/ui/glow-card';
import { ShatterButton } from '../components/ui/shatter-button';
import { getHairstyleConfig } from '../config/hairstyles';

interface HairQuizPageProps {
  onVariantSelect: (variant: HairQuizVariant) => void;
  onBack?: () => void;
}

const QUESTIONS = [
  {
    id: 'styling_direction',
    label: 'Как ты обычно укладываешь волосы?',
    options: [
      { value: 'back', label: 'Назад', icon: '⬆️' },
      { value: 'forward', label: 'Вперёд (на лоб)', icon: '⬇️' },
      { value: 'side', label: 'На бок', icon: '↗️' },
      { value: 'none', label: 'По-разному / не укладываю', icon: '🔄' },
    ],
  },
  {
    id: 'fringe_preference',
    label: 'Хочешь закрывать лоб чёлкой?',
    options: [
      { value: 'yes', label: 'Да, хочу чёлку', icon: '✅' },
      { value: 'no', label: 'Нет, лоб открыт', icon: '❌' },
      { value: 'unsure', label: 'Не знаю, подскажите', icon: '🤔' },
    ],
  },
  {
    id: 'top_length',
    label: 'Какую длину сверху предпочитаешь?',
    options: [
      { value: 'short', label: 'Коротко (до 3 см)', icon: '✂️' },
      { value: 'medium', label: 'Средне (3–7 см)', icon: '📏' },
      { value: 'long', label: 'Длиннее (7+ см)', icon: '💇' },
    ],
  },
  {
    id: 'sides_style',
    label: 'Как стричь бока и затылок?',
    options: [
      { value: 'skin', label: 'Очень коротко (в ноль / Skin Fade)', icon: '🪒' },
      { value: 'short_fade', label: 'Коротко (низкий/средний фейд)', icon: '📐' },
      { value: 'medium', label: 'Средняя длина (без «в ноль»)', icon: '✂️' },
      { value: 'long_sides', label: 'Длинно по бокам (ножницы, мягкий переход)', icon: '💈' },
      { value: 'natural', label: 'Максимально натурально (без фейда, всё ровно)', icon: '🌿' },
    ],
  },
  {
    id: 'styling_time',
    label: 'Сколько времени готов тратить на укладку?',
    options: [
      { value: 'minimal', label: '0–2 минуты (без укладки)', icon: '⚡' },
      { value: 'moderate', label: '3–7 минут', icon: '⏱️' },
      { value: 'extended', label: '10+ минут (готов заморочиться)', icon: '🎨' },
    ],
  },
  {
    id: 'hair_type',
    label: 'Какая у тебя текстура волос?',
    options: [
      { value: 'straight', label: 'Прямые', icon: '📏' },
      { value: 'wavy', label: 'Волнистые', icon: '🌊' },
      { value: 'curly', label: 'Кудрявые / вьющиеся', icon: '🌀' },
    ],
  },
  {
    id: 'face_shape',
    label: 'Форма лица (примерно)',
    options: [
      { value: 'oval', label: 'Овальное', icon: '🥚' },
      { value: 'round', label: 'Круглое', icon: '⭕' },
      { value: 'square', label: 'Квадратное', icon: '⬜' },
      { value: 'rectangular', label: 'Прямоугольное / вытянутое', icon: '📐' },
      { value: 'triangle', label: 'Треугольное', icon: '🔺' },
      { value: 'heart', label: 'Сердцевидное', icon: '❤️' },
    ],
  },
  {
    id: 'beard',
    label: 'Носишь бороду?',
    options: [
      { value: 'none', label: 'Нет / гладко', icon: '😶' },
      { value: 'stubble', label: 'Щетина / короткая', icon: '🧔' },
      { value: 'full', label: 'Средняя / длинная', icon: '🧔‍♂️' },
    ],
  },
];

export const HairQuizPage: React.FC<HairQuizPageProps> = ({ onVariantSelect, onBack }) => {
  const [answers, setAnswers] = useState<Partial<HairQuizAnswers>>({});
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [variants, setVariants] = useState<HairQuizVariant[]>([]);
  const [showResults, setShowResults] = useState(false);

  const currentQuestion = QUESTIONS[currentQuestionIndex];
  const isLastQuestion = currentQuestionIndex === QUESTIONS.length - 1;
  const isAllAnswered = QUESTIONS.every((q) => answers[q.id as keyof HairQuizAnswers]);

  const handleAnswer = (value: string) => {
    setAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: value,
    }));
    if (isTelegramWebApp()) hapticFeedback('light');

    setTimeout(() => {
      if (!isLastQuestion) {
        setCurrentQuestionIndex((prev) => prev + 1);
      }
    }, 300);
  };

  const handleBack = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex((prev) => prev - 1);
      if (isTelegramWebApp()) hapticFeedback('light');
    }
  };

  const handleSubmit = async () => {
    if (!isAllAnswered) {
      toast.error('Заполните все вопросы');
      return;
    }

    setIsLoading(true);
    if (isTelegramWebApp()) hapticFeedback('heavy');

    try {
      const response = await apiClient.suggestHaircutsByQuiz(answers as HairQuizAnswers);

      if (response.variants && response.variants.length > 0) {
        setVariants(response.variants);
        setShowResults(true);
        toast.success(`Подобрано ${response.variants.length} вариантов!`);
        if (isTelegramWebApp()) notificationFeedback('success');
      } else {
        toast.error('Не удалось подобрать варианты. Попробуйте ещё раз.');
        if (isTelegramWebApp()) notificationFeedback('error');
      }
    } catch (error: unknown) {
      console.error('Error in quiz:', error);
      const err = error as { detail?: string; message?: string };
      const message = err?.detail || err?.message || 'Ошибка при подборе стрижек';
      toast.error(message, { duration: 5000 });
      if (isTelegramWebApp()) notificationFeedback('error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVariantSelect = (variant: HairQuizVariant) => {
    if (isTelegramWebApp()) hapticFeedback('medium');
    onVariantSelect(variant);
  };

  // Results View
  if (showResults && variants.length > 0) {
    return (
      <div className="space-y-6 pb-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center space-y-2"
        >
          <h2 className="text-2xl font-bold text-white">
            🎯 Тебе подойдут {variants.length} {variants.length === 1 ? 'вариант' : variants.length < 5 ? 'варианта' : 'вариантов'}
          </h2>
          <p className="text-sm text-sheriff-text-secondary">
            AI подобрал стрижки под твои предпочтения. Нажми «Примерить» — и посмотри, как это будет выглядеть на тебе!
          </p>
        </motion.div>

        <div className="space-y-4">
          <AnimatePresence>
            {variants.map((variant, index) => (
              <motion.div
                key={variant.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{ delay: index * 0.1 }}
                style={{ touchAction: 'pan-y' }}
              >
                <GlowCard 
                  glowColor="gold" 
                  customSize 
                  className="cursor-pointer overflow-hidden"
                >
                  <motion.div
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.99 }}
                    onClick={() => handleVariantSelect(variant)}
                    className="relative"
                  >

                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1">
                          {(() => {
                            const styleConfig = variant.style_id ? getHairstyleConfig(variant.style_id) : null;
                            const displayTitle = styleConfig?.title || variant.title;
                            return (
                              <>
                                <h3 className="text-xl font-bold text-white mb-2">{displayTitle}</h3>
                                {styleConfig?.shortDescription && (
                                  <p className="text-xs text-sheriff-text-secondary/70 mb-2">
                                    {styleConfig.shortDescription}
                                  </p>
                                )}
                              </>
                            );
                          })()}
                          {(variant.reason || variant.description) && (
                            <p className="text-xs text-sheriff-accent/80 mb-3 leading-relaxed italic">
                              {variant.reason || variant.description}
                            </p>
                          )}
                          {(variant.tags && variant.tags.length > 0) && (
                            <div className="flex flex-wrap gap-2">
                              {variant.tags.map((tag, i) => (
                                <span
                                  key={i}
                                  className="px-2 py-1 rounded-full bg-sheriff-accent/10 text-sheriff-accent text-xs font-medium border border-sheriff-accent/20"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                        {!variant.reference_image_url && (
                          <div className="text-2xl">✂️</div>
                        )}
                      </div>
                      <ShatterButton
                        shatterColor="#d4af37"
                        className="w-full"
                        onClick={() => handleVariantSelect(variant)}
                      >
                        Примерить на мне
                      </ShatterButton>
                    </div>
                  </motion.div>
                </GlowCard>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {onBack && (
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onBack}
            className="w-full btn-secondary rounded-full"
          >
            Назад к вопросам
          </motion.button>
        )}
      </div>
    );
  }

  // Loading View
  if (isLoading) {
    return (
      <Loader text="AI-барбер подбирает стрижки..." />
    );
  }

  // Quiz View
  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center space-y-2"
      >
        <h2 className="text-2xl font-bold text-white">Подбор стрижки</h2>
        <p className="text-sm text-sheriff-text-secondary">
          Ответьте на вопросы, и AI подберёт идеальные варианты
        </p>
        
        {/* Progress Bar */}
        <div className="pt-3">
          <div className="flex items-center justify-center gap-3 text-xs text-sheriff-muted">
            <span>Вопрос {currentQuestionIndex + 1} из {QUESTIONS.length}</span>
          </div>
          <div className="flex gap-1.5 mt-3 justify-center">
            {QUESTIONS.map((_, i) => (
              <motion.div
                key={i}
                initial={false}
                animate={{
                  backgroundColor: i <= currentQuestionIndex ? '#d4af37' : 'rgba(255,255,255,0.1)',
                  boxShadow: i <= currentQuestionIndex ? '0 0 10px rgba(212,175,55,0.5)' : 'none',
                }}
                className="h-1.5 w-8 rounded-full transition-all duration-300"
              />
            ))}
          </div>
        </div>
      </motion.div>

      {/* Question Card */}
      <AnimatePresence mode="wait">
        <motion.div
          key={currentQuestionIndex}
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -30 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
        >
          <GlowCard glowColor="gold" customSize className="overflow-visible">
            <h3 className="text-lg font-bold text-white mb-4">{currentQuestion.label}</h3>
            <div className="space-y-2.5">
              {currentQuestion.options.map((option) => {
                const isSelected = answers[currentQuestion.id as keyof HairQuizAnswers] === option.value;
                return (
                  <motion.button
                    key={option.value}
                    whileHover={{ scale: 1.01, x: 4 }}
                    whileTap={{ scale: 0.99 }}
                    onClick={() => handleAnswer(option.value)}
                    className={`w-full text-left p-4 rounded-xl border transition-all duration-200 ${isSelected
                        ? 'border-sheriff-accent/70 bg-sheriff-accent/10 shadow-[0_0_20px_rgba(212,175,55,0.15)]'
                        : 'border-sheriff-border bg-sheriff-bg hover:border-sheriff-border-hover hover:bg-white/5'
                      }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{option.icon}</span>
                      <span className={`font-medium ${isSelected ? 'text-sheriff-accent' : 'text-white'}`}>
                        {option.label}
                      </span>
                      {isSelected && (
                        <motion.span
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          className="ml-auto text-sheriff-accent"
                        >
                          ✓
                        </motion.span>
                      )}
                    </div>
                  </motion.button>
                );
              })}
            </div>

            {/* Back Button */}
            {currentQuestionIndex > 0 && (
              <motion.button
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                onClick={handleBack}
                className="mt-6 w-full py-3 text-sm text-sheriff-muted hover:text-white hover:bg-white/5 rounded-xl transition-all duration-200 flex items-center justify-center gap-2"
              >
                ← Вернуться назад
              </motion.button>
            )}
          </GlowCard>
        </motion.div>
      </AnimatePresence>

      {/* Submit Button */}
      {isLastQuestion && isAllAnswered && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="fixed inset-x-0 bottom-20 flex justify-center pointer-events-none px-4"
        >
          <ShatterButton
            shatterColor="#d4af37"
            className="pointer-events-auto w-full max-w-md"
            onClick={handleSubmit}
          >
            ✨ Подобрать стрижки
          </ShatterButton>
        </motion.div>
      )}
    </div>
  );
};
