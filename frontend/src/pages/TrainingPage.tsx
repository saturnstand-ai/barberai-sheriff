import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { apiClient } from '../api/client';
import { hapticFeedback, isTelegramWebApp } from '../utils/telegram';
import { GlowCard } from '../components/ui/glow-card';
import { ShatterButton } from '../components/ui/shatter-button';

interface TrainingPageProps {
  onBack?: () => void;
}

export const TrainingPage: React.FC<TrainingPageProps> = ({ onBack }) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const validatePhone = (phoneNumber: string): boolean => {
    // Убираем все нецифровые символы
    const digitsOnly = phoneNumber.replace(/\D/g, '');
    // Проверяем, что осталось минимум 10 цифр (7 + 10 для российского номера)
    return digitsOnly.length >= 10;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Очищаем предыдущие сообщения
    setSuccessMessage('');
    setErrorMessage('');

    // Валидация
    if (!name.trim()) {
      setErrorMessage('Введите имя');
      return;
    }

    if (!phone.trim()) {
      setErrorMessage('Введите телефон');
      return;
    }

    if (!validatePhone(phone)) {
      setErrorMessage('Введите корректный номер телефона (минимум 10 цифр)');
      return;
    }

    setIsSubmitting(true);
    if (isTelegramWebApp()) hapticFeedback('heavy');

    try {
      console.log('Training form: отправка заявки', { name: name.trim(), phone: phone.trim() });
      const result = await apiClient.applyForTraining({
        name: name.trim(),
        phone: phone.trim(),
        source: 'miniapp_sheriff_training',
      });
      console.log('Training form: ответ от сервера', result);

      setSuccessMessage('Заявка отправлена, с вами свяжется администратор.');
      
      if (isTelegramWebApp()) {
        // @ts-ignore
        window.Telegram?.WebApp?.HapticFeedback?.impactOccurred('medium');
      }

      // Очищаем форму
      setName('');
      setPhone('');
    } catch (error: unknown) {
      console.error('Training apply error:', error);
      setErrorMessage('Не удалось отправить заявку. Попробуйте ещё раз.');
      
      if (isTelegramWebApp()) {
        // @ts-ignore
        window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred('error');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center space-y-2"
      >
        <h1 className="text-3xl font-bold text-white">
          Стань барбером в Sheriff
        </h1>
        <h2 className="text-xl font-semibold text-sheriff-accent">
          Обучение с нуля и повышение уровня
        </h2>
        <p className="text-sm text-sheriff-text-secondary mt-4 max-w-sm mx-auto">
          Старт за 30 000 ₽, помогаем выйти в профессию и зарабатывать в барбершопе Sheriff
        </p>
      </motion.div>

      {/* Form Card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <GlowCard glowColor="gold" customSize>
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Name Input */}
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-white mb-2">
                Имя
              </label>
              <input
                id="name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ваше имя"
                className="w-full px-4 py-3 rounded-xl bg-sheriff-bg-elevated border border-sheriff-border text-white placeholder-sheriff-text-secondary focus:outline-none focus:border-sheriff-accent focus:ring-2 focus:ring-sheriff-accent/20 transition-all"
                disabled={isSubmitting}
                required
              />
            </div>

            {/* Phone Input */}
            <div>
              <label htmlFor="phone" className="block text-sm font-medium text-white mb-2">
                Телефон
              </label>
              <input
                id="phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+7 (___) ___-__-__"
                className="w-full px-4 py-3 rounded-xl bg-sheriff-bg-elevated border border-sheriff-border text-white placeholder-sheriff-text-secondary focus:outline-none focus:border-sheriff-accent focus:ring-2 focus:ring-sheriff-accent/20 transition-all"
                disabled={isSubmitting}
                required
              />
            </div>

            {/* Submit Button */}
            <ShatterButton
              shatterColor="#d4af37"
              className="w-full"
              type="submit"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Отправляем...' : 'Оставить заявку'}
            </ShatterButton>

            {/* Success Message */}
            {successMessage && (
              <motion.p
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-sm text-green-400 text-center mt-2"
              >
                {successMessage}
              </motion.p>
            )}

            {/* Error Message */}
            {errorMessage && (
              <motion.p
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-sm text-red-400 text-center mt-2"
              >
                {errorMessage}
              </motion.p>
            )}

            {/* Privacy Notice */}
            <p className="text-xs text-sheriff-text-secondary/60 text-center mt-4">
              Отправляя заявку, вы соглашаетесь с обработкой персональных данных.
            </p>
          </form>
        </GlowCard>
      </motion.div>

      {/* Back Button */}
      {onBack && (
        <motion.button
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={onBack}
          className="w-full btn-secondary rounded-full"
        >
          ← Назад
        </motion.button>
      )}
    </div>
  );
};

