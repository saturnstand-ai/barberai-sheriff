import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { GlowCard } from '../components/ui/glow-card';
import { openExternal } from '../lib/telegram';

interface PromotionsPageProps {
  onBack?: () => void;
}

interface Promo {
  id: string;
  title: string;
  description: string;
  price: string;
  conditions?: string;
  imageKey: string;
  bookingUrl?: string;
}

// Auto-load all images from assets/promos/ using Vite's import.meta.glob
// Exclude README.md and other non-image files
const promoImages = import.meta.glob<{ default: string }>('../assets/promos/*.{png,jpg,jpeg,webp,svg,PNG,JPG,JPEG}', { eager: true });

// Create a map of imageKey -> image URL
const imageMap: Record<string, string> = {};
for (const path in promoImages) {
  const fileName = path.split('/').pop()?.split('.')[0];
  if (fileName) {
    imageMap[fileName] = promoImages[path].default;
  }
}

// Booking URL from config
const BOOKING_URL = 'https://n1689603.yclients.com/';

const PROMOTIONS: Promo[] = [
  {
    id: 'first-haircut',
    title: 'Первая стрижка',
    description: 'Специальная цена для новых клиентов',
    price: '590 ₽',
    conditions: 'Только для новых клиентов',
    imageKey: 'promo_first_haircut',
    bookingUrl: BOOKING_URL,
  },
  {
    id: 'student',
    title: 'Стрижка студента',
    description: 'При предъявлении студенческого',
    price: '720 ₽',
    conditions: 'Требуется студенческий билет',
    imageKey: 'promo_student',
    bookingUrl: BOOKING_URL,
  },
  {
    id: 'father-son',
    title: 'Папа + сын',
    description: 'Семейная стрижка со скидкой',
    price: '1200 ₽',
    conditions: 'Две стрижки по цене одной',
    imageKey: 'promo_father_son',
    bookingUrl: BOOKING_URL,
  },
];

// PromoCard component with loading state
const PromoCard: React.FC<{ promo: Promo; index: number }> = ({ promo, index }) => {
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);

  const handleBooking = () => {
    if (promo.bookingUrl) {
      openExternal(promo.bookingUrl);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2 + index * 0.1 }}
    >
      <GlowCard glowColor="gold" customSize>
        <div className="flex flex-col h-full">
          {/* Image container with fixed aspect ratio and contain fit */}
          <div className="relative w-full rounded-xl overflow-hidden bg-gradient-to-br from-sheriff-bg-elevated to-sheriff-bg mb-4 border border-sheriff-border/50" style={{ aspectRatio: '16/10' }}>
            {/* Loading skeleton */}
            {!imageLoaded && !imageError && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="w-12 h-12 border-4 border-sheriff-accent/20 border-t-sheriff-accent rounded-full animate-spin" />
              </div>
            )}
            
            {/* Image */}
            {imageMap[promo.imageKey] && !imageError ? (
              <img
                src={imageMap[promo.imageKey]}
                alt={promo.title}
                loading="lazy"
                decoding="async"
                className={`w-full h-full object-contain transition-opacity duration-300 ${imageLoaded ? 'opacity-100' : 'opacity-0'}`}
                onLoad={() => setImageLoaded(true)}
                onError={() => setImageError(true)}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-6xl">🎁</div>
            )}
          </div>

          {/* Content - compact text below image */}
          <div className="flex-1 flex flex-col px-1">
            <h3 className="text-xl font-bold text-white mb-1 leading-tight line-clamp-1">
              {promo.title}
            </h3>
            <p className="text-sm text-sheriff-text-secondary mb-2 leading-snug line-clamp-2">
              {promo.description}
            </p>
            
            {/* Price */}
            <div className="mb-3">
              <span className="text-3xl font-bold text-sheriff-accent tracking-tight">
                {promo.price}
              </span>
            </div>

            {/* Conditions (small text) */}
            {promo.conditions && (
              <p className="text-xs text-sheriff-muted mb-3 leading-relaxed">
                {promo.conditions}
              </p>
            )}

            {/* CTA Button */}
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleBooking}
              className="w-full py-2.5 px-4 bg-sheriff-accent hover:bg-sheriff-accent/90 text-sheriff-bg font-semibold rounded-lg transition-colors duration-200 shadow-lg shadow-sheriff-accent/20"
            >
              Записаться
            </motion.button>
          </div>
        </div>
      </GlowCard>
    </motion.div>
  );
};

export const PromotionsPage: React.FC<PromotionsPageProps> = ({ onBack }) => {
  return (
    <div className="space-y-6 pb-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center space-y-2"
      >
        <h1 className="text-3xl font-bold text-white">
          🎉 Акции
        </h1>
        <p className="text-sm text-sheriff-text-secondary mt-2">
          Выгодные предложения от барбершопа Sheriff
        </p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="space-y-4"
      >
        {PROMOTIONS.map((promo, index) => (
          <PromoCard key={promo.id} promo={promo} index={index} />
        ))}
      </motion.div>

      {onBack && (
        <motion.button
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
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
