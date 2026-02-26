import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { getTelegramUser, hapticFeedback } from '../utils/telegram';
import type { Master, Service } from '../types';
import { MasterCard } from './MasterCard';
import { BookingPreview } from './BookingPreview';
import { PremiumButton } from './ui/PremiumButton';

const MASTERS: Master[] = [
  {
    id: 'master_1',
    name: 'Дмитрий',
    experience: 'Стаж 7 лет',
    description: 'Специализируется на классических и современных стрижках, точные fade, работа с бородой',
    price_from: 1800,
  },
  {
    id: 'master_2',
    name: 'Александр',
    experience: 'Стаж 5 лет',
    description: 'Креативные стрижки, работа с длинными волосами, текстурирование, укладки',
    price_from: 1500,
  },
  {
    id: 'master_3',
    name: 'Михаил',
    experience: 'Стаж 10 лет',
    description: 'Традиционный барбершоп стиль, классика, королевское бритьё, камуфляж седины',
    price_from: 2000,
  },
];

const SERVICES: Service[] = [
  { id: 'haircut', name: 'Стрижка', price: 1500, duration: 60 },
  { id: 'haircut_beard', name: 'Стрижка + борода', price: 2000, duration: 90 },
  { id: 'styling', name: 'Укладка', price: 800, duration: 30 },
  { id: 'camouflage', name: 'Камуфляж седины', price: 1200, duration: 45 },
  { id: 'coloring', name: 'Тонирование', price: 2500, duration: 120 },
  { id: 'complex', name: 'Комплекс (стрижка + борода + укладка)', price: 2500, duration: 120 },
];

const generateDates = () => {
  const dates = [];
  const today = new Date();
  for (let i = 0; i < 7; i++) {
    const date = new Date(today);
    date.setDate(today.getDate() + i);
    dates.push({
      value: date.toISOString().split('T')[0],
      label: date.toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'short' }),
    });
  }
  return dates;
};

const generateTimeSlots = () => {
  const slots = [];
  for (let hour = 11; hour <= 20; hour++) {
    for (let minute = 0; minute < 60; minute += 30) {
      if (hour === 20 && minute > 0) break;
      const time = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
      slots.push(time);
    }
  }
  return slots;
};

type BookingStep = 'master' | 'service' | 'datetime' | 'contacts' | 'preview';

export const BookingTab: React.FC = () => {
  const user = getTelegramUser();
  const [step, setStep] = useState<BookingStep>('master');
  const [selectedMaster, setSelectedMaster] = useState<string | null>(null);
  const [selectedService, setSelectedService] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedTime, setSelectedTime] = useState<string>('');
  const [name, setName] = useState(user?.first_name || '');
  const [phone, setPhone] = useState('');
  const [comment, setComment] = useState('');
  const [showPreview, setShowPreview] = useState(false);

  const dates = generateDates();
  const timeSlots = generateTimeSlots();
  const selectedMasterData = MASTERS.find(m => m.id === selectedMaster);
  const selectedServiceData = SERVICES.find(s => s.id === selectedService);

  const handleMasterSelect = (masterId: string) => {
    setSelectedMaster(masterId);
    hapticFeedback('light');
  };

  const handleServiceSelect = (serviceId: string) => {
    setSelectedService(serviceId);
    hapticFeedback('light');
  };

  const goToNextStep = () => {
    const steps: BookingStep[] = ['master', 'service', 'datetime', 'contacts', 'preview'];
    const currentIndex = steps.indexOf(step);
    if (currentIndex < steps.length - 1) {
      setStep(steps[currentIndex + 1]);
      hapticFeedback('medium');
    }
  };

  const goToPrevStep = () => {
    const steps: BookingStep[] = ['master', 'service', 'datetime', 'contacts', 'preview'];
    const currentIndex = steps.indexOf(step);
    if (currentIndex > 0) {
      setStep(steps[currentIndex - 1]);
      hapticFeedback('light');
    }
  };


  const getStepNumber = (): number => {
    const steps: BookingStep[] = ['master', 'service', 'datetime', 'contacts'];
    return steps.indexOf(step) + 1;
  };
  const totalSteps = 4;

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6 pb-24">
      <div className="text-center">
        <h2 className="text-2xl font-bold text-slate-50 mb-2">📝 Онлайн-запись</h2>
        <p className="text-slate-400 text-sm">
          {step === 'master' && 'Выберите топ-мастера'}
          {step === 'service' && 'Выберите услугу'}
          {step === 'datetime' && 'Выберите время'}
          {step === 'contacts' && 'Ваши контакты'}
          {step === 'preview' && 'AI Примерка'}
        </p>
      </div>

      {step !== 'preview' && (
        <div className="bg-gradient-to-br from-slate-900 to-slate-950 p-4 rounded-2xl border border-white/10 shadow-xl">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-slate-500">Шаг {getStepNumber()} из {totalSteps}</span>
            <span className="text-xs text-amber-400 font-bold">{Math.round((getStepNumber() / totalSteps) * 100)}%</span>
          </div>
          <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${(getStepNumber() / totalSteps) * 100}%` }}
              className="h-full bg-amber-400 rounded-full shadow-[0_0_10px_rgba(251,191,36,0.5)]"
            />
          </div>
        </div>
      )}

      <AnimatePresence mode="wait">
        {step === 'master' && (
          <motion.div key="master" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-4">
            {MASTERS.map((master) => (
              <MasterCard key={master.id} master={master} isSelected={selectedMaster === master.id} onSelect={handleMasterSelect} />
            ))}
            {selectedMaster && (
              <PremiumButton
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                onClick={goToNextStep}
                variant="primary"
                fullWidth
              >
                Далее: Выбор услуги →
              </PremiumButton>
            )}
          </motion.div>
        )}

        {step === 'service' && (
          <motion.div key="service" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-4">
            <div className="grid grid-cols-1 gap-3">
              {SERVICES.map((service) => (
                <motion.button
                  key={service.id}
                  whileHover={{ scale: 1.01, y: -2 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => handleServiceSelect(service.id)}
                  className={`p-4 rounded-2xl text-left transition-all duration-200 border shadow-xl ${selectedService === service.id 
                    ? 'bg-amber-400/10 border-amber-400/70 shadow-[0_0_20px_rgba(251,191,36,0.15)]' 
                    : 'bg-gradient-to-br from-slate-900 to-slate-950 border-white/10 hover:border-white/25'}`}
                >
                  <div className="flex justify-between items-center mb-1">
                    <h4 className="font-bold text-slate-50">{service.name}</h4>
                    <span className="text-amber-400 font-bold">{service.price} ₽</span>
                  </div>
                  <p className="text-xs text-slate-500">⏱️ {service.duration} мин</p>
                </motion.button>
              ))}
            </div>
            <div className="flex gap-3">
              <PremiumButton onClick={goToPrevStep} variant="secondary" className="flex-1">← Назад</PremiumButton>
              {selectedService && <PremiumButton onClick={goToNextStep} variant="primary" className="flex-1">Далее →</PremiumButton>}
            </div>
          </motion.div>
        )}

        {step === 'datetime' && (
          <motion.div key="datetime" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-6">
            <div>
              <label className="text-sm font-bold text-slate-50 mb-3 block">Дата</label>
              <div className="grid grid-cols-2 gap-2">
                {dates.map((date) => (
                  <button
                    key={date.value}
                    onClick={() => { setSelectedDate(date.value); hapticFeedback('light'); }}
                    className={`px-4 py-3 rounded-xl font-semibold text-sm transition-all duration-200 border ${selectedDate === date.value 
                      ? 'bg-amber-400 text-black border-amber-400 shadow-[0_0_15px_rgba(251,191,36,0.3)]' 
                      : 'bg-gradient-to-br from-slate-900 to-slate-950 text-slate-200 border-white/10 hover:border-white/25'}`}
                  >
                    {date.label}
                  </button>
                ))}
              </div>
            </div>
            {selectedDate && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
                <label className="text-sm font-bold text-slate-50 mb-3 block">Время</label>
                <div className="grid grid-cols-3 gap-2 max-h-60 overflow-y-auto pr-1 hide-scrollbar">
                  {timeSlots.map((time) => (
                    <button
                      key={time}
                      onClick={() => { setSelectedTime(time); hapticFeedback('light'); }}
                      className={`px-3 py-2 rounded-lg font-semibold text-sm transition-all duration-200 border ${selectedTime === time 
                        ? 'bg-amber-400 text-black border-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.3)]' 
                        : 'bg-gradient-to-br from-slate-900 to-slate-950 text-slate-200 border-white/10 hover:border-white/25'}`}
                    >
                      {time}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
            <div className="flex gap-3">
              <PremiumButton onClick={goToPrevStep} variant="secondary" className="flex-1">← Назад</PremiumButton>
              {selectedDate && selectedTime && <PremiumButton onClick={goToNextStep} variant="primary" className="flex-1">Далее →</PremiumButton>}
            </div>
          </motion.div>
        )}

        {step === 'contacts' && (
          <motion.div key="contacts" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-4">
            <div className="bg-gradient-to-br from-slate-900 to-slate-950 p-4 rounded-2xl border-l-4 border-amber-400 shadow-xl">
              <h3 className="font-bold text-slate-50 mb-2">Ваша запись:</h3>
              <p className="text-sm text-slate-300">{selectedServiceData?.name} — {selectedServiceData?.price} ₽</p>
              <p className="text-xs text-slate-500 mt-1">Мастер: {selectedMasterData?.name}</p>
              <p className="text-xs text-slate-500">📅 {dates.find(d => d.value === selectedDate)?.label} в {selectedTime}</p>
            </div>
            <div className="space-y-3">
              <input 
                type="text" 
                value={name} 
                onChange={(e) => setName(e.target.value)} 
                placeholder="Ваше имя" 
                className="w-full px-4 py-3 rounded-xl bg-slate-900/80 border border-white/10 text-slate-50 placeholder-slate-500 focus:border-amber-400/50 focus:outline-none focus:ring-2 focus:ring-amber-400/20 transition-all" 
              />
              <input 
                type="tel" 
                value={phone} 
                onChange={(e) => setPhone(e.target.value)} 
                placeholder="+7 (900) 000-00-00" 
                className="w-full px-4 py-3 rounded-xl bg-slate-900/80 border border-white/10 text-slate-50 placeholder-slate-500 focus:border-amber-400/50 focus:outline-none focus:ring-2 focus:ring-amber-400/20 transition-all" 
              />
              <textarea 
                value={comment} 
                onChange={(e) => setComment(e.target.value)} 
                placeholder="Комментарий..." 
                className="w-full h-20 px-4 py-3 rounded-xl bg-slate-900/80 border border-white/10 text-slate-50 placeholder-slate-500 focus:border-amber-400/50 focus:outline-none focus:ring-2 focus:ring-amber-400/20 resize-none transition-all" 
              />
            </div>
            <div className="bg-gradient-to-br from-slate-900 to-slate-950 p-4 rounded-2xl flex items-center gap-3 border border-white/10 shadow-xl">
               <input 
                 type="checkbox" 
                 checked={showPreview} 
                 onChange={(e) => setShowPreview(e.target.checked)} 
                 className="w-5 h-5 rounded border-white/30 text-amber-400 focus:ring-amber-400 bg-slate-800" 
               />
               <div className="text-sm">
                 <p className="font-bold text-slate-50">AI Примерка</p>
                 <p className="text-slate-500 text-xs">Посмотреть результат на фото</p>
               </div>
            </div>
            <div className="flex gap-3">
              <PremiumButton onClick={goToPrevStep} variant="secondary" className="flex-1">← Назад</PremiumButton>
              <PremiumButton onClick={() => window.open('https://n1689603.yclients.com/', '_blank', 'noopener,noreferrer')} variant="primary" className="flex-1">Записаться</PremiumButton>
            </div>
          </motion.div>
        )}

        {step === 'preview' && (
          <motion.div key="preview" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-4">
            <BookingPreview masterId={selectedMaster || undefined} />
            <div className="flex gap-3">
              <PremiumButton onClick={() => setStep('contacts')} variant="secondary" className="flex-1">← Назад</PremiumButton>
              <PremiumButton onClick={() => window.open('https://n1689603.yclients.com/', '_blank', 'noopener,noreferrer')} variant="primary" className="flex-1">Подтвердить запись</PremiumButton>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

